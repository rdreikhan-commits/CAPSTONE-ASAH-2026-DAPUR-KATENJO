import React, { useMemo, useState } from 'react';
import { CalendarDays, CheckCircle2, ClipboardList, CreditCard, MessageCircle, MessageSquare, Monitor, Percent, Plus, Printer, Scale, Search, Sparkles, UtensilsCrossed, Wallet, X } from 'lucide-react';
import { computeMenuGramAndHPP, computeOrderGramAndHPP, formatRupiah } from '../../lib/accounting';
import { extractApiError, getAuthToken, suggestExpenseAccount, type ExpenseAccountSuggestion } from '../../lib/apiClient';
import { DEFAULT_TABLES } from '../../lib/tables';
import { loadPrinters, printOrderViaWifi, triggerCashDrawer, type PrinterStation } from '../../lib/printerManager';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { PrinterSettingsPanel } from './PrinterSettingsPanel';
import type {
  AppState,
  CashFlowCategory,
  MenuCategory,
  Order,
  OrderStatus,
  ReservationBooking,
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
    paymentStatus?: 'PAID' | 'UNPAID';
    customItems?: Array<{ id: string; name: string; price: number; qty: number }>;
    actorName: string;
    actorRole: UserRole;
  }) => string | null;
  onAppendOrderItems: (params: {
    orderId: string;
    cart: Record<string, number>;
    customItems?: Array<{ id: string; name: string; price: number; qty: number }>;
    notes?: string;
    actorName: string;
    actorRole: UserRole;
  }) => boolean;
  onAdjustOpenBillItem: (params: {
    orderId: string;
    menuId: string;
    delta: number;
    actorName: string;
    actorRole: UserRole;
  }) => boolean;
  onCancelOpenBill: (params: {
    orderId: string;
    actorName: string;
    actorRole: UserRole;
  }) => boolean;
  onSettleOrder: (params: {
    orderId: string;
    payment: string;
    promoCode?: string;
    actorName: string;
    actorRole: UserRole;
  }) => boolean;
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
  onAddReservation: (booking: Omit<ReservationBooking, 'id' | 'createdAt'>) => string;
  onUpdateReservationStatus: (id: string, status: ReservationBooking['status']) => void;
  activeSubTab?: 'antrean' | 'pos' | 'pengeluaran' | 'shift' | 'reservasi';
  onChangeSubTab?: (tab: 'antrean' | 'pos' | 'pengeluaran' | 'shift' | 'reservasi') => void;
}

const PRICE_SUFFIX_MULTIPLIER: Record<string, number> = {
  rb: 1000,
  ribu: 1000,
  k: 1000,
  jt: 1_000_000,
  juta: 1_000_000,
};

/** Deteksi harga dari ekor kalimat, mis. "ayam 2000" -> 2000, "galon 15rb" -> 15000, "kopi 2 jt" -> 2000000. */
// Kas kecil tidak menambah stok bahan di gudang. Kategori "Belanja Stok Bahan Baku" dikeluarkan dari
// beban operasional (karena dianggap aset persediaan), sehingga uang kas keluar tanpa persediaan
// bertambah dan neraca tidak seimbang. Pembelian bahan kas kecil dicatat sebagai beban habis pakai.
// Pembelian stok sungguhan dicatat lewat Produk & Inventori (restock / PO).
const PETTY_STOCK_CATEGORY = 'Bahan Baku Habis Pakai (Kas Kecil)';
function toPettyCashCategory(category: string): string {
  return category === 'Belanja Stok Bahan Baku' ? PETTY_STOCK_CATEGORY : category;
}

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
  onAppendOrderItems,
  onAdjustOpenBillItem,
  onCancelOpenBill,
  onSettleOrder,
  onAddShiftReconciliation,
  onAddCashExpense,
  onAddReservation,
  onUpdateReservationStatus,
  activeSubTab,
  onChangeSubTab,
}: ModuleTransaksiProps) {
  const [internalSubTab, setInternalSubTab] = useState<
    'antrean' | 'pos' | 'pengeluaran' | 'shift' | 'reservasi'
  >('antrean');
  const subTab = activeSubTab ?? internalSubTab;
  const setSubTab = (tab: 'antrean' | 'pos' | 'pengeluaran' | 'shift' | 'reservasi') => {
    setInternalSubTab(tab);
    onChangeSubTab?.(tab);
  };
  const [rsvType, setRsvType] = useState<ReservationBooking['type']>('Reservasi Meja');
  const [rsvCustomer, setRsvCustomer] = useState('');
  const [rsvPhone, setRsvPhone] = useState('');
  const [rsvEvent, setRsvEvent] = useState('');
  const [rsvDate, setRsvDate] = useState(() => {
    const d = new Date(Date.now() + 86400000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [rsvTime, setRsvTime] = useState('18:30');
  const [rsvArea, setRsvArea] = useState('Lantai 2 (Area Nugas)');
  const [rsvPackage, setRsvPackage] = useState('Paket Prasmanan Sunda (35rb/pax)');
  const [rsvPax, setRsvPax] = useState(15);
  const [rsvTotal, setRsvTotal] = useState(525000);
  const [rsvDp, setRsvDp] = useState(200000);
  const [rsvNotes, setRsvNotes] = useState('');
  const [rsvFilter, setRsvFilter] = useState<'Semua' | ReservationBooking['type']>('Semua');

  const computeHMinus = (dateStr: string) => {
    if (!dateStr) return '-';
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const target = new Date(`${dateStr}T00:00:00`);
    const diffDays = Math.round((target.getTime() - today.getTime()) / 86400000);
    if (diffDays === 0) return 'Hari H';
    if (diffDays > 0) return `H-${diffDays}`;
    return `Lewat ${Math.abs(diffDays)} hari`;
  };
  const [expCategory, setExpCategory] = useState<string>('Operasional & Utilitas');
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState(25000);
  const [expMethod, setExpMethod] = useState('Tunai / Kas');
  const [expSuggestion, setExpSuggestion] = useState<ExpenseAccountSuggestion | null>(null);
  const [expSuggestedPrice, setExpSuggestedPrice] = useState<number | null>(null);
  const [expSuggestLoading, setExpSuggestLoading] = useState(false);
  const [expSuggestError, setExpSuggestError] = useState('');
  const [expFormError, setExpFormError] = useState('');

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
    if (expSuggestion?.appCategory) setExpCategory(toPettyCashCategory(expSuggestion.appCategory));
    if (expSuggestedPrice !== null) setExpAmount(expSuggestedPrice);
  }
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'UNPAID' | OrderStatus>('ALL');
  const [orderSearch, setOrderSearch] = useState('');
  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);
  const [receiptIsKitchenTicket, setReceiptIsKitchenTicket] = useState(false);
  const [settleTargetOrder, setSettleTargetOrder] = useState<Order | null>(null);
  const [settleMethod, setSettleMethod] = useState('Tunai / Cash');
  const [settlePromo, setSettlePromo] = useState('NONE');
  const [settleCashReceived, setSettleCashReceived] = useState<number | ''>('');
  const [posCashReceived, setPosCashReceived] = useState<number | ''>('');
  const [receiptCashMeta, setReceiptCashMeta] = useState<
    Record<string, { cashReceived: number; changeAmount: number }>
  >({});
  const [settledSuccess, setSettledSuccess] = useState<{
    order: Order;
    payment: string;
    total: number;
    discount: number;
    cashReceived?: number;
    changeAmount?: number;
  } | null>(null);

  const printReceiptOnly = () => {
    document.body.classList.add('printing-receipt');
    const cleanup = () => {
      document.body.classList.remove('printing-receipt');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    setTimeout(cleanup, 1000);
  };

  const [posCart, setPosCart] = useState<Record<string, number>>({});
  const [posSearch, setPosSearch] = useState('');
  const [posCategory, setPosCategory] = useState<'Semua' | MenuCategory>('Semua');
  const [posCustomer, setPosCustomer] = useState('Pelanggan Walk-in');
  const [posTable, setPosTable] = useState(
    () => (state.tables && state.tables.length > 0 ? state.tables : DEFAULT_TABLES)[0]?.name ?? ''
  );
  const [posPayment, setPosPayment] = useState('Tunai / Cash');
  const [posPaymentMode, setPosPaymentMode] = useState<'PAID' | 'UNPAID'>('PAID');
  const [targetOpenBillId, setTargetOpenBillId] = useState<string | null>(null);
  const [confirmCancelBill, setConfirmCancelBill] = useState<string | null>(null);
  const [confirmClearCart, setConfirmClearCart] = useState(false);
  const [posPromo, setPosPromo] = useState('NONE');
  const [posNotes, setPosNotes] = useState('');
  const [posRightTab, setPosRightTab] = useState<'produk' | 'custom' | 'riwayat'>('produk');
  const [customCartItems, setCustomCartItems] = useState<
    Array<{ id: string; name: string; price: number; qty: number }>
  >([]);
  const [customName, setCustomName] = useState('');
  const [customPrice, setCustomPrice] = useState(10000);
  const [customQty, setCustomQty] = useState(1);
  const [posShowPromo, setPosShowPromo] = useState(false);
  const [posShowNote, setPosShowNote] = useState(false);
  const [posShowKitchenModal, setPosShowKitchenModal] = useState(false);
  const [kitchenStations, setKitchenStations] = useState<
    Record<'KASIR' | 'BAR' | 'KITCHEN' | 'CHECKER', boolean>
  >({
    KASIR: false,
    BAR: true,
    KITCHEN: true,
    CHECKER: true,
  });
  const [kitchenTargetHistoryOrder, setKitchenTargetHistoryOrder] = useState<Order | null>(null);
  const [showMergeModal, setShowMergeModal] = useState(false);
  const [mergeSelectedIds, setMergeSelectedIds] = useState<string[]>([]);
  const [refundTargetOrder, setRefundTargetOrder] = useState<Order | null>(null);
  const [refundMode, setRefundMode] = useState<'full' | 'partial' | 'cancel'>('full');
  const [refundSelectedIds, setRefundSelectedIds] = useState<string[]>([]);
  const [refundLogs, setRefundLogs] = useState<
    Array<{ id: string; orderId: string; amount: number; mode: string; itemsSummary: string; time: string }>
  >(() => {
    try {
      const raw = localStorage.getItem('katendjo_refund_logs_v1');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [splitTargetOrder, setSplitTargetOrder] = useState<Order | null>(null);
  const [splitSelectedIds, setSplitSelectedIds] = useState<string[]>([]);
  const [selectedHistoryOrder, setSelectedHistoryOrder] = useState<Order | null>(null);
  const [showOrderLogModal, setShowOrderLogModal] = useState(false);
  const [showPosPrinterModal, setShowPosPrinterModal] = useState(false);
  const [wifiPrintNotice, setWifiPrintNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [stockWarningMenu, setStockWarningMenu] = useState<AppState['menus'][number] | null>(null);
  const [variantPickerMenu, setVariantPickerMenu] = useState<AppState['menus'][number] | null>(null);
  const [itemDetailDraft, setItemDetailDraft] = useState<{
    menu: AppState['menus'][number];
    editingKey?: string;
    isCustom?: boolean;
    variant: string;
    qty: number;
    price: number;
    discount: number;
    discountType: 'rp' | 'pct';
    note: string;
    dineIn: boolean;
  } | null>(null);
  const [posItemMeta, setPosItemMeta] = useState<
    Record<string, { variant?: string; note?: string; dineIn?: boolean }>
  >({});

  const activeHistoryOrder = useMemo(() => {
    if (!selectedHistoryOrder) return null;
    return state.orders.find((o) => o.id === selectedHistoryOrder.id) || null;
  }, [selectedHistoryOrder, state.orders]);

  const menuCategoriesById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const m of state.menus) map[m.id] = m.category;
    return map;
  }, [state.menus]);

  const handleDirectWifiPrint = async (
    order: Order,
    isKitchenTicket: boolean,
    stations?: PrinterStation[],
    respectStationCategories = true
  ) => {
    setWifiPrintNotice({
      ok: true,
      text: `Mengirim ${isKitchenTicket ? 'tiket dapur/bar' : 'struk'} #${order.id}...`,
    });
    const res = await printOrderViaWifi({
      order,
      outletName: state.settings.name,
      outletAddress: state.settings.address,
      receiptFooter: state.settings.receiptFooter,
      isKitchenTicket,
      stations,
      menuCategoriesById,
      respectStationCategories,
      authToken: getAuthToken(),
    });
    if (res.ok) {
      const skippedText =
        res.skipped.length > 0 ? ` (Dilewati tanpa item cocok: ${res.skipped.join(', ')})` : '';
      setWifiPrintNotice({
        ok: true,
        text: `Berhasil dicetak ke ${res.sent.join(', ')}.${skippedText}`,
      });
    } else {
      const firstFail = res.failed[0] || '';
      const isLocalConn =
        firstFail.includes('USB:') ||
        firstFail.includes('BT:') ||
        firstFail.includes('SERIAL:') ||
        firstFail.includes('WIN:');
      setWifiPrintNotice({
        ok: false,
        text:
          res.failed.length > 0
            ? isLocalConn
              ? `Printer gagal mencetak (${firstFail}). Periksa koneksi USB/Bluetooth/Windows di tab Printer.`
              : `Printer tidak merespons (${firstFail}). Pastikan perangkat berada di Wi-Fi yang sama dengan printer.`
            : 'Belum ada item/printer aktif untuk stasiun ini. Cek Pengaturan Printer.',
      });
    }
  };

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

  const unpaidOrders = useMemo(
    () => state.orders.filter((o) => o.paymentStatus === 'UNPAID'),
    [state.orders]
  );

  const targetOpenBillOrder = useMemo(
    () => (targetOpenBillId ? state.orders.find((o) => o.id === targetOpenBillId) || null : null),
    [state.orders, targetOpenBillId]
  );

  const orderStatusCounts = useMemo(
    () => ({
      ALL: state.orders.length,
      UNPAID: unpaidOrders.length,
      Baru: state.orders.filter((o) => o.status === 'Baru').length,
      Diproses: state.orders.filter((o) => o.status === 'Diproses').length,
      Selesai: state.orders.filter((o) => o.status === 'Selesai').length,
    }),
    [state.orders, unpaidOrders.length]
  );

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return state.orders.filter((o) => {
      if (statusFilter === 'UNPAID') {
        if (o.paymentStatus !== 'UNPAID') return false;
      } else if (statusFilter !== 'ALL' && o.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        o.id.toLowerCase().includes(q) ||
        o.customer.toLowerCase().includes(q) ||
        o.table.toLowerCase().includes(q) ||
        o.items.some((i) => i.name.toLowerCase().includes(q))
      );
    });
  }, [state.orders, statusFilter, orderSearch]);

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
    for (const c of customCartItems) {
      if (c.qty > 0) subtotal += c.price * c.qty;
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
  }, [posCart, customCartItems, posPromo, state.menus, state.ingredients, state.promos]);

  const handlePosCheckout = () => {
    if (targetOpenBillId) {
      const ok = onAppendOrderItems({
        orderId: targetOpenBillId,
        cart: posCart,
        notes: posNotes,
        actorName,
        actorRole: role,
      });
      if (ok) {
        setPosCart({});
        setPosNotes('');
        setTargetOpenBillId(null);
        setSubTab('antrean');
      }
      return;
    }

    const id = onSubmitPosOrder({
      cart: posCart,
      customerName: posCustomer,
      table: posTable,
      payment: posPayment,
      promoCode: posPaymentMode === 'UNPAID' ? 'NONE' : posPromo,
      notes: posNotes,
      channel: 'POS Walk-in',
      paymentStatus: posPaymentMode,
      actorName,
      actorRole: role,
    });
    if (id) {
      setPosCart({});
      setPosNotes('');
      setPosPaymentMode('PAID');
      setSubTab('antrean');
    }
  };

  return (
    <div className="space-y-5">
      {/* Antrean Dapur */}
      {subTab === 'antrean' && (
        <div className="bg-white p-5 rounded-2xl border border-stone-200/90 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-stone-100">
            <div>
              <h3 className="font-bold text-base text-stone-900">Antrean Pesanan</h3>
              <p className="text-xs text-stone-500">
                Perbarui status pesanan agar langsung tersinkron ke perangkat pelanggan.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder="Cari order, nama, meja..."
                  className="pl-8 pr-3 py-1.5 rounded-xl border border-stone-200 bg-stone-50 text-xs text-stone-700 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 w-48 sm:w-56"
                />
              </div>
              <div className="flex flex-wrap items-center gap-1 bg-stone-100 p-1 rounded-xl">
                {(['ALL', 'UNPAID', 'Baru', 'Diproses', 'Selesai'] as const).map((st) => {
                  const count = orderStatusCounts[st];
                  const active = statusFilter === st;
                  const label =
                    st === 'ALL' ? 'Semua' : st === 'UNPAID' ? 'Belum Lunas' : st;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                        active
                          ? st === 'UNPAID'
                            ? 'bg-rose-600 text-white shadow-xs'
                            : 'bg-stone-900 text-white shadow-xs'
                          : st === 'UNPAID' && count > 0
                          ? 'text-rose-700 hover:bg-rose-50'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      <span>{label}</span>
                      <span
                        className={`text-[10px] px-1.5 py-0.2 rounded-full tabular-nums ${
                          active
                            ? 'bg-white/20 text-white'
                            : st === 'UNPAID' && count > 0
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-stone-200/80 text-stone-600'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="py-10 text-center rounded-2xl border border-dashed border-stone-200 bg-stone-50/50">
              <p className="text-sm font-semibold text-stone-700">Belum ada pesanan yang cocok</p>
              <p className="text-xs text-stone-500 mt-1">
                Ubah filter status atau kata kunci pencarian untuk melihat pesanan lainnya.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5">
              {filteredOrders.map((order) => {
                const ordStats = computeOrderGramAndHPP(order, state.menus, state.ingredients);
                const statusBadgeStyle =
                  order.status === 'Baru'
                    ? 'bg-amber-100 text-amber-800 border-amber-200'
                    : order.status === 'Diproses'
                    ? 'bg-blue-100 text-blue-800 border-blue-200'
                    : 'bg-emerald-100 text-emerald-800 border-emerald-200';
                const cardTopAccent =
                  order.status === 'Baru'
                    ? 'border-t-amber-500'
                    : order.status === 'Diproses'
                    ? 'border-t-blue-600'
                    : 'border-t-emerald-600';

                return (
                  <div
                    key={order.id}
                    className={`rounded-2xl border border-stone-200 border-t-4 ${cardTopAccent} bg-white p-4 shadow-2xs hover:shadow-sm transition flex flex-col justify-between gap-3.5`}
                  >
                    {/* Card Header */}
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm text-stone-900 tracking-tight">
                            {order.id.startsWith('#') ? order.id : `#${order.id}`}
                          </span>
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${statusBadgeStyle}`}
                          >
                            {order.status}
                          </span>
                          {order.paymentStatus === 'UNPAID' && (
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200">
                              Belum Lunas
                            </span>
                          )}
                          <span className="text-xs font-semibold text-stone-800">
                            {order.customer}
                          </span>
                        </div>
                        <span className="text-[11px] text-stone-400 shrink-0">{order.time}</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-stone-500">
                        <span className="bg-stone-100 text-stone-700 font-medium px-2 py-0.5 rounded-md border border-stone-200/70">
                          {order.table}
                        </span>
                        {role !== 'WAITERS' && (
                          <span className="inline-flex items-center gap-1">
                            <Scale className="w-3 h-3 text-emerald-700" />
                            <span>
                              {ordStats.totalGram}g bahan
                              {(role === 'PEMILIK' || role === 'KASIR') &&
                                ` · HPP ${formatRupiah(ordStats.totalHPP)}`}
                            </span>
                          </span>
                        )}
                      </div>

                      {/* Order Items */}
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {order.items.map((i, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1 bg-stone-50 border border-stone-200/80 text-stone-700 px-2.5 py-1 rounded-lg text-xs"
                          >
                            <strong className="text-stone-900">{i.qty}×</strong>
                            <span>{i.name}</span>
                          </span>
                        ))}
                      </div>

                      {order.notes && (
                        <div className="text-[11px] text-amber-900 bg-amber-50/70 border border-amber-200/70 rounded-xl px-3 py-1.5 italic">
                          Catatan: "{order.notes}"
                        </div>
                      )}
                    </div>

                    {/* Card Footer */}
                    <div className="pt-3 border-t border-stone-100 flex flex-wrap items-center justify-between gap-2.5">
                      {(role === 'PEMILIK' || role === 'KASIR') ? (
                        <div className="tabular-nums">
                          <div className="text-[11px] text-stone-500">{order.payment}</div>
                          <div className="font-bold text-base text-emerald-800 leading-tight">
                            {formatRupiah(order.total)}
                          </div>
                        </div>
                      ) : (
                        <div />
                      )}

                      <div className="flex flex-wrap items-center gap-2">
                        <div className="flex items-center gap-1 bg-stone-100 p-1 rounded-xl">
                          {(['Baru', 'Diproses', 'Selesai'] as const).map((st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => onUpdateOrderStatus(order.id, st)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                                order.status === st
                                  ? st === 'Baru'
                                    ? 'bg-amber-500 text-white shadow-2xs'
                                    : st === 'Diproses'
                                    ? 'bg-blue-600 text-white shadow-2xs'
                                    : 'bg-emerald-600 text-white shadow-2xs'
                                  : 'text-stone-600 hover:bg-white/70'
                              }`}
                            >
                              {st}
                            </button>
                          ))}
                        </div>

                        {(role === 'PEMILIK' || role === 'KASIR') && order.paymentStatus === 'UNPAID' && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setTargetOpenBillId(order.id);
                                setPosCart({});
                                setPosNotes('');
                                setSubTab('pos');
                              }}
                              className="px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-300 hover:bg-amber-100 text-amber-900 text-xs font-semibold transition"
                            >
                              Edit Bill
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSettleTargetOrder(order);
                                setSettleMethod('Tunai / Cash');
                                setSettlePromo('NONE');
                              }}
                              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition"
                            >
                              Lunasi Bill
                            </button>
                          </>
                        )}

                        {(role === 'PEMILIK' || role === 'KASIR') && (
                          <button
                            type="button"
                            onClick={() => setReceiptOrder(order)}
                            className="px-3 py-1.5 rounded-xl bg-white border border-stone-300 hover:bg-stone-50 text-stone-700 text-xs font-semibold inline-flex items-center gap-1.5 transition"
                          >
                            <Printer className="w-3.5 h-3.5" /> Struk
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Kasir POS (Layout Split gaya Olsera: Kiri Keranjang/Bill, Kanan Grid Menu) */}
      {subTab === 'pos' && (() => {
        const cartEntries = Object.entries(posCart)
          .filter(([, q]) => q > 0)
          .map(([id, qty]) => ({
            menu: state.menus.find((m) => m.id === id),
            qty,
          }))
          .filter((x): x is { menu: NonNullable<typeof x.menu>; qty: number } => Boolean(x.menu));

        const totalItemCount =
          (targetOpenBillOrder
            ? targetOpenBillOrder.items.reduce((s, it) => s + it.qty, 0)
            : 0) +
          cartEntries.reduce((s, x) => s + x.qty, 0) +
          customCartItems.reduce((s, x) => s + x.qty, 0);

        const cartHasItems = cartEntries.length > 0 || customCartItems.length > 0;

        const activeTotalDisplay = targetOpenBillOrder
          ? targetOpenBillOrder.total + posTotals.subtotal
          : posTotals.total;

        const submitKitchenOpenBill = (shouldPrint: boolean) => {
          const newItemsSnapshot = [
            ...cartEntries.map((x) => ({
              menuId: x.menu.id,
              name: x.menu.name,
              qty: x.qty,
              price: x.menu.price,
            })),
            ...customCartItems.map((c) => ({
              menuId: c.id,
              name: c.name,
              qty: c.qty,
              price: c.price,
            })),
          ];
          const activeStations = 'Dapur & Bar';

          if (targetOpenBillId && targetOpenBillOrder) {
            const ok = onAppendOrderItems({
              orderId: targetOpenBillId,
              cart: posCart,
              customItems: customCartItems,
              notes: posNotes,
              actorName,
              actorRole: role,
            });
            if (ok) {
              if (shouldPrint) {
                setReceiptIsKitchenTicket(true);
                setReceiptOrder({
                  ...targetOpenBillOrder,
                  id: `${targetOpenBillOrder.id} (TAMBAHAN)`,
                  items: newItemsSnapshot,
                  subtotal: posTotals.subtotal,
                  total: posTotals.subtotal,
                  notes: posNotes || activeStations,
                });
                setTimeout(printReceiptOnly, 200);
              }
              setPosCart({});
              setCustomCartItems([]);
              setPosNotes('');
              setTargetOpenBillId(null);
              setPosShowKitchenModal(false);
            }
            return;
          }
          const id = onSubmitPosOrder({
            cart: posCart,
            customItems: customCartItems,
            customerName: posCustomer,
            table: posTable,
            payment: 'Open Bill (Belum Lunas)',
            promoCode: 'NONE',
            notes: posNotes,
            channel: 'POS Walk-in',
            paymentStatus: 'UNPAID',
            actorName,
            actorRole: role,
          });
          if (id) {
            if (shouldPrint) {
              setReceiptIsKitchenTicket(true);
              setReceiptOrder({
                id,
                time: 'Hari ini, Baru saja',
                createdAt: new Date().toISOString(),
                period: 'today',
                channel: 'POS Walk-in',
                customer: posCustomer,
                table: posTable,
                items: newItemsSnapshot,
                subtotal: posTotals.subtotal,
                discount: 0,
                total: posTotals.subtotal,
                promoCode: 'NONE',
                payment: activeStations || 'Dapur & Bar',
                paymentStatus: 'UNPAID',
                status: 'Baru',
                notes: posNotes,
              });
              setTimeout(printReceiptOnly, 200);
            }
            setPosCart({});
            setCustomCartItems([]);
            setPosNotes('');
            setPosShowKitchenModal(false);
          }
        };

        return (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-start">
            {/* PANEL KIRI: KERANJANG / BILL AKTIF / DETAIL HISTORI YANG DIKLIK */}
            {activeHistoryOrder ? (
              <div className="md:col-span-5 bg-white rounded-2xl border border-stone-200/90 overflow-hidden shadow-xs flex flex-col">
                <div className="bg-emerald-700 text-white px-4 py-3 flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] uppercase tracking-wider text-emerald-100 font-semibold">
                      RIWAYAT TRANSAKSI ·{' '}
                      {activeHistoryOrder.id.startsWith('#')
                        ? activeHistoryOrder.id
                        : `#${activeHistoryOrder.id}`}
                    </div>
                    <div className="font-bold text-sm truncate mt-0.5">
                      {activeHistoryOrder.customer} · {activeHistoryOrder.table}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="px-2 py-1 rounded-lg bg-emerald-800 text-[10px] font-bold">
                      {activeHistoryOrder.payment}
                    </span>
                    <button
                      type="button"
                      title="Buat Pesanan Baru"
                      onClick={() => {
                        setSelectedHistoryOrder(null);
                        setShowOrderLogModal(false);
                        setWifiPrintNotice(null);
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-white text-emerald-800 hover:bg-emerald-50 text-[11px] font-bold inline-flex items-center gap-1 shadow-xs"
                    >
                      <Plus className="w-3.5 h-3.5" /> Baru
                    </button>
                  </div>
                </div>

                <div className="px-4 py-2 bg-stone-50 border-b border-stone-200 flex items-center justify-between text-[11px] text-stone-600">
                  <span>{activeHistoryOrder.time}</span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                    Lunas · {activeHistoryOrder.status}
                  </span>
                </div>

                <div className="grid grid-cols-12 px-4 py-2 text-[11px] font-semibold text-stone-500 border-b border-stone-100 bg-white">
                  <span className="col-span-6">Item</span>
                  <span className="col-span-3 text-center">Qty</span>
                  <span className="col-span-3 text-right">Total</span>
                </div>

                <div className="divide-y divide-stone-100 max-h-[260px] overflow-y-auto px-4">
                  {activeHistoryOrder.items.map((it) => (
                    <div
                      key={it.menuId}
                      className="py-2.5 grid grid-cols-12 items-center gap-1 text-xs"
                    >
                      <div className="col-span-6 min-w-0">
                        <div className="font-semibold text-stone-800 truncate">{it.name}</div>
                        <div className="text-[11px] text-stone-400">
                          @ {formatRupiah(it.price)}
                        </div>
                      </div>
                      <div className="col-span-3 text-center font-bold text-stone-700">
                        {it.qty}×
                      </div>
                      <div className="col-span-3 text-right font-bold tabular-nums text-stone-900">
                        {formatRupiah(it.price * it.qty)}
                      </div>
                    </div>
                  ))}
                </div>

                {activeHistoryOrder.notes && (
                  <div className="mx-4 my-2 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
                    Catatan: {activeHistoryOrder.notes}
                  </div>
                )}

                {wifiPrintNotice && (
                  <div
                    className={`mx-4 mb-2 px-3 py-2 rounded-xl border text-[11px] ${
                      wifiPrintNotice.ok
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-amber-50 border-amber-200 text-amber-900'
                    }`}
                  >
                    {wifiPrintNotice.text}
                  </div>
                )}

                {showOrderLogModal && (
                  <div className="mx-4 mb-2 p-2.5 rounded-xl bg-stone-50 border border-stone-200 text-[11px] space-y-0.5 text-stone-600">
                    <div className="font-bold text-stone-800">Log Transaksi:</div>
                    <div>
                      • Masuk: {activeHistoryOrder.time} ({activeHistoryOrder.channel})
                    </div>
                    <div>• Status Dapur: {activeHistoryOrder.status}</div>
                    <div>• Pembayaran: {activeHistoryOrder.paymentStatus}</div>
                  </div>
                )}

                <div className="px-4 py-2.5 bg-stone-50 border-t border-stone-200 text-xs flex items-center justify-between">
                  <span className="text-stone-600">
                    Jumlah Item: {activeHistoryOrder.items.reduce((s, it) => s + it.qty, 0)}
                  </span>
                  <span className="text-base font-extrabold text-emerald-800 tabular-nums">
                    Total: {formatRupiah(activeHistoryOrder.total)}
                  </span>
                </div>

                <div className="p-3 border-t border-stone-200 bg-white grid grid-cols-2 gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => void handleDirectWifiPrint(activeHistoryOrder, false)}
                    className="py-2.5 px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    <Printer className="w-3.5 h-3.5" /> Cetak Ulang
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setKitchenTargetHistoryOrder(activeHistoryOrder);
                      setPosShowKitchenModal(true);
                    }}
                    className="py-2.5 px-3 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <UtensilsCrossed className="w-3.5 h-3.5 text-emerald-700" /> Kirim Dapur
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const msg = `Struk ${activeHistoryOrder.id} (${state.settings.name})%0ATotal: ${formatRupiah(activeHistoryOrder.total)}`;
                      window.open(`https://wa.me/?text=${msg}`, '_blank');
                    }}
                    className="py-2 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                  </button>
                  {(role === 'PEMILIK' || role === 'KASIR') && (
                    <button
                      type="button"
                      onClick={() => {
                        setRefundTargetOrder(activeHistoryOrder);
                        setRefundMode('full');
                        setRefundSelectedIds(activeHistoryOrder.items.map((it) => it.menuId));
                      }}
                      className="py-2 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-semibold"
                    >
                      Refund / Batal
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setReceiptOrder(activeHistoryOrder)}
                    className="py-2 px-3 rounded-xl bg-white hover:bg-stone-50 border border-stone-300 text-stone-700 font-semibold"
                  >
                    Preview Struk
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowOrderLogModal((v) => !v)}
                    className="py-2 px-3 rounded-xl bg-white hover:bg-stone-50 border border-stone-300 text-stone-700 font-semibold"
                  >
                    {showOrderLogModal ? 'Tutup Log' : 'Lihat Log'}
                  </button>
                </div>
              </div>
            ) : (
            <div className="md:col-span-5 bg-white rounded-2xl border border-stone-200/90 overflow-hidden shadow-xs flex flex-col">
              {/* Header Bar Atas */}
              <div className="bg-emerald-700 text-white px-4 py-3 flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] uppercase tracking-wider text-emerald-100 font-semibold">
                    {targetOpenBillOrder
                      ? `OPEN BILL #${targetOpenBillOrder.id}`
                      : 'DINE-IN · PESANAN BARU'}
                  </div>
                  <div className="flex items-center gap-2 mt-0.5">
                    {targetOpenBillOrder ? (
                      <span className="font-bold text-sm truncate">
                        {targetOpenBillOrder.customer} · {targetOpenBillOrder.table}
                      </span>
                    ) : (
                      <select
                        value={posTable}
                        onChange={(e) => setPosTable(e.target.value)}
                        className="bg-emerald-800/80 text-white text-xs font-bold px-2 py-1 rounded-lg border border-emerald-500/50 focus:outline-none"
                      >
                        {(state.tables && state.tables.length > 0 ? state.tables : DEFAULT_TABLES).map(
                          (t) => (
                            <option key={t.id} value={t.name} className="text-stone-900 bg-white">
                              {t.name}
                            </option>
                          )
                        )}
                      </select>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPosRightTab(posRightTab === 'riwayat' ? 'produk' : 'riwayat')}
                    className="px-2.5 py-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-[11px] font-bold border border-emerald-500/40 relative"
                    title="Lihat Open Bill & Riwayat"
                  >
                    Bill ({unpaidOrders.length})
                  </button>
                  <button
                    type="button"
                    title="Pesanan Baru"
                    onClick={() => {
                      setTargetOpenBillId(null);
                      setPosCart({});
                      setPosNotes('');
                      setPosPromo('NONE');
                      setPosCustomer('Pelanggan Walk-in');
                    }}
                    className="w-8 h-8 rounded-full bg-white text-emerald-800 hover:bg-emerald-50 flex items-center justify-center font-bold shadow-xs"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Input Nama Pelanggan Ringkas */}
              {!targetOpenBillOrder && (
                <div className="px-4 py-2 bg-stone-50 border-b border-stone-200 flex items-center justify-between gap-2 text-xs">
                  <span className="text-stone-500 font-medium shrink-0">Pelanggan:</span>
                  <input
                    type="text"
                    value={posCustomer}
                    onChange={(e) => setPosCustomer(e.target.value)}
                    className="flex-1 bg-transparent font-semibold text-stone-800 focus:outline-none text-right"
                  />
                </div>
              )}

              {/* Tabel Item Pesanan */}
              <div className="divide-y divide-stone-100 max-h-[calc(100vh-420px)] min-h-[150px] overflow-y-auto text-xs">
                <div className="grid grid-cols-12 px-4 py-2 bg-stone-100/80 text-[11px] font-semibold text-stone-500">
                  <div className="col-span-5">Item</div>
                  <div className="col-span-4 text-center">Qty</div>
                  <div className="col-span-3 text-right">Total</div>
                </div>

                {targetOpenBillOrder?.items.map((it) => (
                  <div
                    key={`bill-${it.menuId}`}
                    className="grid grid-cols-12 items-center px-4 py-2.5 bg-amber-50/40"
                  >
                    <div className="col-span-5 pr-1">
                      <div className="font-semibold text-stone-900 leading-tight">{it.name}</div>
                      <div className="text-[10px] text-amber-700 font-medium">
                        Tersimpan · {formatRupiah(it.price)}
                      </div>
                    </div>
                    <div className="col-span-4 flex items-center justify-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          onAdjustOpenBillItem({
                            orderId: targetOpenBillOrder.id,
                            menuId: it.menuId,
                            delta: -1,
                            actorName,
                            actorRole: role,
                          })
                        }
                        className="w-6 h-6 rounded-md bg-white border border-stone-300 font-bold"
                      >
                        -
                      </button>
                      <span className="w-5 text-center font-bold tabular-nums">{it.qty}</span>
                      <button
                        type="button"
                        onClick={() =>
                          onAdjustOpenBillItem({
                            orderId: targetOpenBillOrder.id,
                            menuId: it.menuId,
                            delta: 1,
                            actorName,
                            actorRole: role,
                          })
                        }
                        className="w-6 h-6 rounded-md bg-emerald-700 text-white font-bold"
                      >
                        +
                      </button>
                    </div>
                    <div className="col-span-3 text-right font-bold tabular-nums text-stone-900">
                      {formatRupiah(it.price * it.qty)}
                    </div>
                  </div>
                ))}

                {!cartHasItems && !targetOpenBillOrder ? (
                  <div className="py-10 text-center text-stone-400 text-xs px-4">
                    Ketuk menu di sebelah kanan atau tambah Menu Custom untuk memulai pesanan.
                  </div>
                ) : (
                  <>
                    {cartEntries.map(({ menu, qty }) => {
                      const meta = posItemMeta[menu.id];
                      return (
                        <div
                          key={menu.id}
                          onClick={() =>
                            setItemDetailDraft({
                              menu,
                              editingKey: menu.id,
                              isCustom: false,
                              variant: meta?.variant || '',
                              qty,
                              price: menu.price,
                              discount: 0,
                              discountType: 'rp',
                              note: meta?.note || '',
                              dineIn: meta?.dineIn !== false,
                            })
                          }
                          className="grid grid-cols-12 items-center px-4 py-2.5 cursor-pointer hover:bg-stone-50 transition"
                        >
                          <div className="col-span-5 pr-1">
                            <div className="font-semibold text-stone-900 leading-tight">{menu.name}</div>
                            {meta?.variant && (
                              <div className="text-[10px] font-bold text-emerald-700 uppercase mt-0.5">
                                {meta.variant}
                              </div>
                            )}
                            {meta?.note && (
                              <div className="text-[10px] text-amber-700 italic truncate">
                                {meta.note}
                              </div>
                            )}
                            <div className="text-[10px] text-stone-500 tabular-nums">
                              {formatRupiah(menu.price)}
                            </div>
                          </div>
                          <div
                            className="col-span-4 flex items-center justify-center gap-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setPosCart((p) => ({ ...p, [menu.id]: Math.max(0, (p[menu.id] || 0) - 1) }))
                              }
                              className="w-6 h-6 rounded-md bg-stone-100 border border-stone-300 font-bold"
                            >
                              -
                            </button>
                            <span className="w-5 text-center font-bold tabular-nums">{qty}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setPosCart((p) => ({ ...p, [menu.id]: (p[menu.id] || 0) + 1 }))
                              }
                              className="w-6 h-6 rounded-md bg-emerald-700 text-white font-bold"
                            >
                              +
                            </button>
                          </div>
                          <div className="col-span-3 text-right font-bold tabular-nums text-stone-900">
                            {formatRupiah(menu.price * qty)}
                          </div>
                        </div>
                      );
                    })}
                    {customCartItems.map((c) => {
                      const cMeta = posItemMeta[c.id];
                      return (
                        <div key={c.id} className="grid grid-cols-12 items-center px-4 py-2.5 bg-emerald-50/40">
                          <div className="col-span-5 pr-1">
                            <div className="font-semibold text-stone-900 leading-tight">
                              {c.name}{' '}
                              <span className="text-[9px] font-bold px-1 py-0.2 rounded bg-emerald-100 text-emerald-800">
                                Custom
                              </span>
                            </div>
                            {cMeta?.variant && (
                              <div className="text-[10px] font-bold text-emerald-700 uppercase mt-0.5">
                                {cMeta.variant}
                              </div>
                            )}
                            {cMeta?.note && (
                              <div className="text-[10px] text-amber-700 italic truncate">
                                {cMeta.note}
                              </div>
                            )}
                            <div className="text-[10px] text-stone-500 tabular-nums">
                              {formatRupiah(c.price)}
                            </div>
                          </div>
                        <div className="col-span-4 flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setCustomCartItems((prev) =>
                                prev
                                  .map((it) => (it.id === c.id ? { ...it, qty: it.qty - 1 } : it))
                                  .filter((it) => it.qty > 0)
                              )
                            }
                            className="w-6 h-6 rounded-md bg-stone-100 border border-stone-300 font-bold"
                          >
                            -
                          </button>
                          <span className="w-5 text-center font-bold tabular-nums">{c.qty}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setCustomCartItems((prev) =>
                                prev.map((it) => (it.id === c.id ? { ...it, qty: it.qty + 1 } : it))
                              )
                            }
                            className="w-6 h-6 rounded-md bg-emerald-700 text-white font-bold"
                          >
                            +
                          </button>
                        </div>
                        <div className="col-span-3 text-right font-bold tabular-nums text-stone-900">
                          {formatRupiah(c.price * c.qty)}
                        </div>
                      </div>
                      );
                    })}
                  </>
                )}
              </div>

              {/* Ringkasan Subtotal, Diskon, Dilayani Oleh */}
              <div className="px-4 py-2.5 bg-stone-50 border-t border-stone-200 text-xs space-y-1 tabular-nums">
                {posTotals.discount > 0 && !targetOpenBillOrder && (
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span>Diskon ({posPromo})</span>
                    <span>-{formatRupiah(posTotals.discount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-stone-600">
                  <span>Jumlah Item: {totalItemCount}</span>
                  <span>Dilayani oleh: {actorName}</span>
                </div>
              </div>

              {/* Popover Promo & Catatan bila aktif */}
              {posShowPromo && !targetOpenBillOrder && (
                <div className="px-4 py-2 bg-emerald-50/70 border-t border-emerald-200 text-xs">
                  <select
                    value={posPromo}
                    onChange={(e) => setPosPromo(e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-emerald-300 rounded-xl bg-white"
                  >
                    <option value="NONE">Tanpa Promo / Diskon</option>
                    {state.promos
                      .filter((p) => p.active)
                      .map((p) => (
                        <option key={p.code} value={p.code}>
                          {p.code} — {p.title}
                        </option>
                      ))}
                  </select>
                </div>
              )}

              {posShowNote && (
                <div className="px-4 py-2 bg-amber-50/70 border-t border-amber-200 text-xs">
                  <input
                    type="text"
                    value={posNotes}
                    onChange={(e) => setPosNotes(e.target.value)}
                    placeholder="Catatan dapur (kurang gula, sambal pisah...)"
                    className="w-full px-3 py-1.5 border border-amber-300 rounded-xl bg-white"
                  />
                </div>
              )}

              {/* Toolbar Ikon Bulat ala Olsera */}
              <div className="px-3 py-3 border-t border-stone-200 bg-white">
                <div className="grid grid-cols-6 gap-1.5 text-center">
                  <button
                    type="button"
                    disabled={!targetOpenBillOrder && cartEntries.length === 0}
                    onClick={() => {
                      if (targetOpenBillOrder) {
                        setReceiptOrder(targetOpenBillOrder);
                      } else if (cartHasItems) {
                        setReceiptOrder({
                          id: 'DRAFT-CEK',
                          time: 'Hari ini, Baru saja',
                          createdAt: new Date().toISOString(),
                          period: 'today',
                          channel: 'POS Walk-in',
                          customer: posCustomer,
                          table: posTable,
                          items: [
                            ...cartEntries.map((x) => ({
                              menuId: x.menu.id,
                              name: x.menu.name,
                              qty: x.qty,
                              price: x.menu.price,
                            })),
                            ...customCartItems.map((c) => ({
                              menuId: c.id,
                              name: c.name,
                              qty: c.qty,
                              price: c.price,
                            })),
                          ],
                          subtotal: posTotals.subtotal,
                          discount: posTotals.discount,
                          total: posTotals.total,
                          promoCode: posPromo,
                          payment: 'Periksa Bill',
                          paymentStatus: 'UNPAID',
                          status: 'Baru',
                          notes: posNotes,
                        });
                      }
                    }}
                    className="flex flex-col items-center gap-1 group disabled:opacity-40"
                  >
                    <span className="w-9 h-9 rounded-full border border-emerald-200 bg-emerald-50/50 group-hover:bg-emerald-100 text-emerald-700 flex items-center justify-center">
                      <Printer className="w-4 h-4" />
                    </span>
                    <span className="text-[10px] text-stone-600 leading-tight">Cetak Periksa</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPosShowPromo((v) => !v)}
                    className="flex flex-col items-center gap-1 group"
                  >
                    <span
                      className={`w-9 h-9 rounded-full border flex items-center justify-center ${
                        posPromo !== 'NONE' || posShowPromo
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-emerald-200 bg-emerald-50/50 group-hover:bg-emerald-100 text-emerald-700'
                      }`}
                    >
                      <Percent className="w-4 h-4" />
                    </span>
                    <span className="text-[10px] text-stone-600 leading-tight">Voucher</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPosShowNote((v) => !v)}
                    className="flex flex-col items-center gap-1 group"
                  >
                    <span
                      className={`w-9 h-9 rounded-full border flex items-center justify-center ${
                        posNotes || posShowNote
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-emerald-200 bg-emerald-50/50 group-hover:bg-emerald-100 text-emerald-700'
                      }`}
                    >
                      <MessageSquare className="w-4 h-4" />
                    </span>
                    <span className="text-[10px] text-stone-600 leading-tight">Catatan</span>
                  </button>

                  <button
                    type="button"
                    disabled={!cartHasItems}
                    onClick={() => setPosShowKitchenModal(true)}
                    className="flex flex-col items-center gap-1 group disabled:opacity-40"
                  >
                    <span className="w-9 h-9 rounded-full border border-amber-300 bg-amber-50 group-hover:bg-amber-100 text-amber-800 flex items-center justify-center">
                      <UtensilsCrossed className="w-4 h-4" />
                    </span>
                    <span className="text-[10px] text-stone-600 leading-tight">Kirim Dapur</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const itemsTxt = (targetOpenBillOrder
                        ? targetOpenBillOrder.items
                        : [
                            ...cartEntries.map((x) => ({ name: x.menu.name, qty: x.qty })),
                            ...customCartItems.map((c) => ({ name: c.name, qty: c.qty })),
                          ]
                      )
                        .map((i) => `- ${i.qty}x ${i.name}`)
                        .join('\n');
                      const msg = encodeURIComponent(
                        `*Pesanan Dapoer Katendjo*\nPelanggan: ${
                          targetOpenBillOrder?.customer || posCustomer
                        }\nMeja: ${targetOpenBillOrder?.table || posTable}\n${itemsTxt}\n*Total: ${formatRupiah(
                          activeTotalDisplay
                        )}*`
                      );
                      window.open(`https://wa.me/?text=${msg}`, '_blank', 'noopener,noreferrer');
                    }}
                    className="flex flex-col items-center gap-1 group"
                  >
                    <span className="w-9 h-9 rounded-full border border-emerald-200 bg-emerald-50/50 group-hover:bg-emerald-100 text-emerald-700 flex items-center justify-center">
                      <MessageCircle className="w-4 h-4" />
                    </span>
                    <span className="text-[10px] text-stone-600 leading-tight">Share WA</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (targetOpenBillOrder) {
                        setConfirmCancelBill(targetOpenBillOrder.id);
                      } else if (cartHasItems) {
                        setConfirmClearCart(true);
                      }
                    }}
                    className="flex flex-col items-center gap-1 group"
                  >
                    <span className="w-9 h-9 rounded-full bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center shadow-xs">
                      <X className="w-4 h-4" />
                    </span>
                    <span className="text-[10px] text-rose-700 font-semibold leading-tight">
                      Batal
                    </span>
                  </button>
                </div>
              </div>

              {/* Pilih Metode Bayar Cepat + Input Uang Diterima & Kembalian + Tombol Hijau Besar */}
              {!targetOpenBillOrder && (
                <div className="px-3 pb-2.5 space-y-2 text-[11px]">
                  <div className="flex items-center gap-1.5">
                    {(['Tunai / Cash', 'QRIS (Di Kasir)', 'Transfer Bank'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          setPosPayment(m);
                          if (m !== 'Tunai / Cash') setPosCashReceived('');
                        }}
                        className={`flex-1 py-1.5 rounded-lg font-semibold border transition ${
                          posPayment === m
                            ? 'bg-stone-900 text-white border-stone-900'
                            : 'bg-stone-50 text-stone-600 border-stone-200 hover:bg-stone-100'
                        }`}
                      >
                        {m === 'Tunai / Cash' ? 'Tunai' : m === 'QRIS (Di Kasir)' ? 'QRIS' : 'Transfer'}
                      </button>
                    ))}
                  </div>
                  {posPayment === 'Tunai / Cash' && cartHasItems && (() => {
                    const effectivePaid = posCashReceived === '' ? posTotals.total : posCashReceived;
                    const changeAmt = Math.max(0, effectivePaid - posTotals.total);
                    const isShort = posCashReceived !== '' && posCashReceived < posTotals.total;
                    return (
                      <div className="p-2.5 rounded-xl bg-stone-50 border border-stone-200 space-y-1.5 tabular-nums">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="font-semibold text-stone-700">Uang Diterima:</span>
                          <div className="flex flex-wrap items-center gap-1">
                            {[
                              { label: 'Pas', val: posTotals.total },
                              { label: '50rb', val: 50000 },
                              { label: '100rb', val: 100000 },
                              { label: '200rb', val: 200000 },
                              { label: '300rb', val: 300000 },
                              { label: '400rb', val: 400000 },
                              { label: '500rb', val: 500000 },
                            ].map((chip) => (
                              <button
                                key={chip.label}
                                type="button"
                                onClick={() => setPosCashReceived(chip.val)}
                                className="px-2 py-0.5 rounded bg-white border border-stone-300 hover:bg-emerald-50 text-[10px] font-semibold text-stone-700"
                              >
                                {chip.label}
                              </button>
                            ))}
                          </div>
                        </div>
                        <input
                          type="number"
                          min={0}
                          step={1000}
                          value={posCashReceived}
                          onChange={(e) =>
                            setPosCashReceived(e.target.value === '' ? '' : Number(e.target.value))
                          }
                          placeholder={`Uang pas (${formatRupiah(posTotals.total)})`}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-bold text-stone-900"
                        />
                        <div className="flex items-center justify-between text-xs pt-0.5">
                          <span className="text-stone-600 font-medium">Kembalian</span>
                          {isShort ? (
                            <span className="font-bold text-rose-600">
                              Kurang {formatRupiah(posTotals.total - (posCashReceived || 0))}
                            </span>
                          ) : (
                            <span className="font-extrabold text-emerald-700">
                              {formatRupiah(changeAmt)}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}

              {targetOpenBillOrder ? (
                <div className="grid grid-cols-2">
                  <button
                    type="button"
                    disabled={!cartHasItems}
                    onClick={() => submitKitchenOpenBill(false)}
                    className="py-3.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold text-xs"
                  >
                    Simpan Tambahan (+{formatRupiah(posTotals.subtotal)})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSettleTargetOrder(targetOpenBillOrder);
                      setSettleMethod('Tunai / Cash');
                      setSettlePromo('NONE');
                      setSettleCashReceived('');
                    }}
                    className="py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm tabular-nums"
                  >
                    Lunasi {formatRupiah(targetOpenBillOrder.total)}
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-12">
                  <button
                    type="button"
                    disabled={!cartHasItems}
                    onClick={() => setPosShowKitchenModal(true)}
                    className="col-span-5 py-3.5 min-h-[48px] bg-amber-600 hover:bg-amber-700 disabled:bg-stone-200 disabled:text-stone-400 text-white font-bold text-xs transition"
                  >
                    Open Bill (Bayar Nanti)
                  </button>
                  <button
                    type="button"
                    disabled={
                      !cartHasItems ||
                      (posPayment === 'Tunai / Cash' &&
                        posCashReceived !== '' &&
                        posCashReceived < posTotals.total)
                    }
                    onClick={() => {
                      const paidCash =
                        posPayment === 'Tunai / Cash'
                          ? posCashReceived === ''
                            ? posTotals.total
                            : posCashReceived
                          : posTotals.total;
                      const changeAmt = Math.max(0, paidCash - posTotals.total);
                      const snapshotItems = [
                        ...cartEntries.map((x) => ({
                          menuId: x.menu.id,
                          name: x.menu.name,
                          qty: x.qty,
                          price: x.menu.price,
                        })),
                        ...customCartItems.map((c) => ({
                          menuId: c.id,
                          name: c.name,
                          qty: c.qty,
                          price: c.price,
                        })),
                      ];
                      const id = onSubmitPosOrder({
                        cart: posCart,
                        customItems: customCartItems,
                        customerName: posCustomer,
                        table: posTable,
                        payment: posPayment,
                        promoCode: posPromo,
                        notes: posNotes,
                        channel: 'POS Walk-in',
                        paymentStatus: 'PAID',
                        actorName,
                        actorRole: role,
                      });
                      if (id) {
                        if (posPayment === 'Tunai / Cash') {
                          setReceiptCashMeta((prev) => ({
                            ...prev,
                            [id]: { cashReceived: paidCash, changeAmount: changeAmt },
                          }));
                        }
                        setSettledSuccess({
                          order: {
                            id,
                            time: 'Hari ini, Baru saja',
                            createdAt: new Date().toISOString(),
                            period: 'today',
                            channel: 'POS Walk-in',
                            customer: posCustomer,
                            table: posTable,
                            items: snapshotItems,
                            subtotal: posTotals.subtotal,
                            discount: posTotals.discount,
                            total: posTotals.total,
                            promoCode: posPromo,
                            payment: posPayment,
                            paymentStatus: 'PAID',
                            status: 'Diproses',
                            notes: posNotes,
                          },
                          payment: posPayment,
                          total: posTotals.total,
                          discount: posTotals.discount,
                          cashReceived: posPayment === 'Tunai / Cash' ? paidCash : undefined,
                          changeAmount: posPayment === 'Tunai / Cash' ? changeAmt : undefined,
                        });
                        setPosCart({});
                        setCustomCartItems([]);
                        setPosNotes('');
                        setPosPromo('NONE');
                        setPosCashReceived('');
                      }
                    }}
                    className="col-span-7 py-3.5 min-h-[48px] bg-emerald-600 hover:bg-emerald-700 disabled:bg-stone-300 text-white font-extrabold text-sm sm:text-base tabular-nums transition"
                  >
                    Bayar {formatRupiah(posTotals.total)}
                  </button>
                </div>
              )}
            </div>
            )}

            {/* PANEL KANAN: GRID PRODUK & RIWAYAT (Gaya Olsera - Tablet & Desktop) */}
            <div className="md:col-span-7 bg-white rounded-2xl border border-stone-200/90 overflow-hidden shadow-xs">
              <div className="bg-emerald-700 text-white px-4 pt-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-4 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedHistoryOrder(null);
                      setPosRightTab('produk');
                    }}
                    className={`pb-2.5 border-b-2 transition ${
                      posRightTab === 'produk'
                        ? 'border-white text-white'
                        : 'border-transparent text-emerald-100/80 hover:text-white'
                    }`}
                  >
                    Produk ({state.menus.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedHistoryOrder(null);
                      setPosRightTab('custom');
                    }}
                    className={`pb-2.5 border-b-2 transition ${
                      posRightTab === 'custom'
                        ? 'border-white text-white'
                        : 'border-transparent text-emerald-100/80 hover:text-white'
                    }`}
                  >
                    Custom
                  </button>
                  <button
                    type="button"
                    onClick={() => setPosRightTab('riwayat')}
                    className={`pb-2.5 border-b-2 transition ${
                      posRightTab === 'riwayat'
                        ? 'border-white text-white'
                        : 'border-transparent text-emerald-100/80 hover:text-white'
                    }`}
                  >
                    Open Bill ({unpaidOrders.length}) &amp; 10 Riwayat
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPosPrinterModal(true)}
                    className="pb-2.5 border-b-2 border-transparent text-emerald-100/90 hover:text-white inline-flex items-center gap-1 transition"
                  >
                    <Printer className="w-3.5 h-3.5" /> Printer
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await triggerCashDrawer(getAuthToken());
                      setWifiPrintNotice({ ok: res.ok, text: res.message });
                      setPosRightTab('riwayat');
                    }}
                    className="pb-2.5 border-b-2 border-transparent text-amber-200 hover:text-white inline-flex items-center gap-1 transition"
                    title="Buka Laci Kasir (via Printer Kasir RJ11)"
                  >
                    <Wallet className="w-3.5 h-3.5" /> Buka Laci
                  </button>
                </div>
                {posRightTab === 'produk' && (
                  <div className="relative w-full sm:w-56 pb-2">
                    <Search className="w-3.5 h-3.5 text-emerald-100 absolute left-2.5 top-2" />
                    <input
                      type="text"
                      value={posSearch}
                      onChange={(e) => setPosSearch(e.target.value)}
                      placeholder="Cari produk..."
                      className="w-full pl-8 pr-3 py-1 rounded-xl text-xs bg-emerald-800/70 text-white placeholder-emerald-200 border border-emerald-500/40 focus:outline-none focus:bg-emerald-800"
                    />
                  </div>
                )}
              </div>

              {posRightTab === 'produk' ? (
                <div className="p-4 space-y-3">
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

                  <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2 max-h-[calc(100vh-240px)] min-h-[340px] overflow-y-auto pr-1">
                    {state.menus
                      .filter((m) => {
                        const matchCat = posCategory === 'Semua' || m.category === posCategory;
                        const matchQ = m.name.toLowerCase().includes(posSearch.toLowerCase());
                        return matchCat && matchQ;
                      })
                      .map((m) => {
                        const qty = posCart[m.id] || 0;
                        const initials = m.name
                          .split(' ')
                          .slice(0, 2)
                          .map((w) => w[0]?.toUpperCase() || '')
                          .join('');
                        return (
                          <div
                            key={m.id}
                            onClick={() => {
                              if (!m.available) {
                                setStockWarningMenu(m);
                                return;
                              }
                              const isDrink = ['Coffee', 'Milk Base', 'Juice', 'Tea'].includes(
                                m.category
                              );
                              if (isDrink) {
                                setVariantPickerMenu(m);
                              } else {
                                setItemDetailDraft({
                                  menu: m,
                                  variant: '',
                                  qty: 1,
                                  price: m.price,
                                  discount: 0,
                                  discountType: 'rp',
                                  note: '',
                                  dineIn: true,
                                });
                              }
                            }}
                            className={`rounded-xl border overflow-hidden flex flex-col justify-between transition select-none ${
                              !m.available
                                ? 'opacity-45 cursor-not-allowed border-stone-200 bg-stone-50'
                                : qty > 0
                                ? 'cursor-pointer border-emerald-600 ring-2 ring-emerald-500/20 bg-emerald-50/40'
                                : 'cursor-pointer border-stone-200 bg-white hover:border-emerald-500 hover:shadow-xs'
                            }`}
                          >
                            <div className="relative h-16 bg-stone-100">
                              {m.image ? (
                                <img
                                  src={m.image}
                                  alt={m.name}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <div className="w-full h-full bg-gradient-to-br from-stone-600 to-stone-700 flex items-center justify-center text-white font-bold text-xl tracking-wide">
                                  {initials}
                                </div>
                              )}
                              {qty > 0 && (
                                <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-extrabold tabular-nums">
                                  {qty}×
                                </span>
                              )}
                              {!m.available && (
                                <span className="absolute inset-0 bg-black/50 flex items-center justify-center text-[10px] font-bold uppercase">
                                  Habis
                                </span>
                              )}
                            </div>
                            <div className="p-2 space-y-1">
                              <div className="text-[11px] font-semibold text-stone-800 line-clamp-2 leading-tight min-h-[28px]">
                                {m.name}
                              </div>
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-xs font-extrabold text-stone-900 tabular-nums">
                                  {formatRupiah(m.price)}
                                </span>
                                {qty > 0 && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setPosCart((p) => ({
                                        ...p,
                                        [m.id]: Math.max(0, (p[m.id] || 0) - 1),
                                      }));
                                    }}
                                    className="w-5 h-5 rounded bg-stone-200 hover:bg-stone-300 text-stone-800 text-[11px] font-bold"
                                  >
                                    -
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>
              ) : posRightTab === 'custom' ? (
                <div className="p-4 space-y-4 text-xs">
                  <div>
                    <h4 className="font-bold text-sm text-stone-900">Tambah Menu Custom (Di Luar Katalog)</h4>
                    <p className="text-[11px] text-stone-500 mt-0.5">
                      Gunakan untuk pesanan khusus, tambahan porsi, atau item dadakan yang belum terdaftar di menu.
                    </p>
                  </div>

                  <div>
                    <div className="text-[11px] font-semibold text-stone-700 mb-1.5">
                      Pilihan Cepat (1 Ketuk)
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { name: 'Extra Shot Espresso', price: 5000 },
                        { name: 'Nasi Putih Tambahan', price: 6000 },
                        { name: 'Sambal Extra', price: 4000 },
                        { name: 'Es Batu / Gelas', price: 3000 },
                        { name: 'Kemasan Box / Takeaway', price: 3000 },
                      ].map((preset) => (
                        <button
                          key={preset.name}
                          type="button"
                          onClick={() =>
                            setCustomCartItems((prev) => [
                              ...prev,
                              {
                                id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                                name: preset.name,
                                price: preset.price,
                                qty: 1,
                              },
                            ])
                          }
                          className="px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-emerald-50 border border-stone-200 hover:border-emerald-300 text-stone-800 font-semibold transition"
                        >
                          + {preset.name} ({formatRupiah(preset.price)})
                        </button>
                      ))}
                    </div>
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!customName.trim() || customPrice < 0 || customQty <= 0) return;
                      setCustomCartItems((prev) => [
                        ...prev,
                        {
                          id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                          name: customName.trim(),
                          price: customPrice,
                          qty: customQty,
                        },
                      ]);
                      setCustomName('');
                      setCustomQty(1);
                    }}
                    className="p-4 rounded-2xl bg-stone-50 border border-stone-200 space-y-3"
                  >
                    <div>
                      <label className="block font-semibold text-stone-700 mb-1">
                        Nama Menu / Pesanan Custom
                      </label>
                      <input
                        type="text"
                        required
                        value={customName}
                        onChange={(e) => setCustomName(e.target.value)}
                        placeholder="Contoh: Paket Request Acara / Tambah Lauk Ayam"
                        className="w-full px-3 py-2 border border-stone-300 rounded-xl bg-white"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block font-semibold text-stone-700 mb-1">
                          Harga Satuan (Rp)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={500}
                          required
                          value={customPrice}
                          onChange={(e) => setCustomPrice(Number(e.target.value))}
                          className="w-full px-3 py-2 border border-stone-300 rounded-xl bg-white"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-stone-700 mb-1">Jumlah</label>
                        <input
                          type="number"
                          min={1}
                          required
                          value={customQty}
                          onChange={(e) => setCustomQty(Number(e.target.value))}
                          className="w-full px-3 py-2 border border-stone-300 rounded-xl bg-white"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      className="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold"
                    >
                      + Tambah Menu Custom ke Keranjang
                    </button>
                  </form>
                </div>
              ) : (
                <div className="p-4 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-stone-800">
                      10 Order Terakhir &amp; Open Bill Aktif
                    </span>
                    <div className="flex items-center gap-2">
                      {unpaidOrders.length >= 2 && (role === 'PEMILIK' || role === 'KASIR') && (
                        <button
                          type="button"
                          onClick={() => {
                            setMergeSelectedIds(unpaidOrders.slice(0, 2).map((o) => o.id));
                            setShowMergeModal(true);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-sky-50 border border-sky-200 text-sky-800 font-semibold text-[11px] hover:bg-sky-100"
                        >
                          Gabung Open Bill
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSubTab('antrean')}
                        className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-800"
                      >
                        Buka Antrean Lengkap →
                      </button>
                    </div>
                  </div>
                  <div className="max-h-[460px] overflow-y-auto divide-y divide-stone-100 border border-stone-200 rounded-xl bg-white">
                    {state.orders.slice(0, 10).map((ord) => {
                      const isUnpaid = ord.paymentStatus === 'UNPAID';
                      const isActive =
                        (isUnpaid && targetOpenBillId === ord.id) ||
                        (!isUnpaid && activeHistoryOrder?.id === ord.id);
                      return (
                        <div
                          key={ord.id}
                          onClick={() => {
                            setWifiPrintNotice(null);
                            setShowOrderLogModal(false);
                            if (isUnpaid) {
                              setSelectedHistoryOrder(null);
                              setTargetOpenBillId(ord.id);
                              setPosCart({});
                              setPosNotes(ord.notes || '');
                            } else {
                              setTargetOpenBillId(null);
                              setSelectedHistoryOrder(ord);
                            }
                          }}
                          className={`p-3 flex items-start justify-between gap-2.5 cursor-pointer transition ${
                            isActive
                              ? 'bg-emerald-50 border-l-4 border-l-emerald-600'
                              : 'hover:bg-stone-50'
                          }`}
                        >
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold text-stone-900">
                                {ord.id.startsWith('#') ? ord.id : `#${ord.id}`}
                              </span>
                              <span className="font-medium text-stone-700">{ord.customer}</span>
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-stone-100 text-stone-600">
                                {ord.table}
                              </span>
                              {isUnpaid ? (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-700">
                                  Open Bill
                                </span>
                              ) : (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                                  Lunas
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-stone-500 truncate">
                              {ord.items.map((it) => `${it.qty}× ${it.name}`).join(', ')}
                            </p>
                          </div>
                          <div className="shrink-0 text-right space-y-1">
                            <div className="font-bold text-stone-900 tabular-nums">
                              {formatRupiah(ord.total)}
                            </div>
                            <div
                              className="flex flex-wrap items-center justify-end gap-1"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {isUnpaid ? (
                                <>
                                  {ord.items.length >= 2 &&
                                    (role === 'PEMILIK' || role === 'KASIR') && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setSplitTargetOrder(ord);
                                          setSplitSelectedIds([ord.items[0].menuId]);
                                        }}
                                        className="px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-sky-800 text-[10px] font-semibold"
                                      >
                                        Split
                                      </button>
                                    )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSettleTargetOrder(ord);
                                      setSettleMethod('Tunai / Cash');
                                      setSettlePromo('NONE');
                                    }}
                                    className="px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-bold"
                                  >
                                    Lunasi
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => void handleDirectWifiPrint(ord, false)}
                                    className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-semibold"
                                  >
                                    Cetak Ulang
                                  </button>
                                  {(role === 'PEMILIK' || role === 'KASIR') && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRefundTargetOrder(ord);
                                        setRefundMode('full');
                                        setRefundSelectedIds(ord.items.map((it) => it.menuId));
                                      }}
                                      className="px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-[10px] font-semibold"
                                    >
                                      Refund
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  {refundLogs.length > 0 && (
                    <div className="pt-2 border-t border-stone-200 space-y-1.5">
                      <div className="text-[11px] font-bold text-rose-700">
                        Riwayat Pengembalian (Refund)
                      </div>
                      <div className="space-y-1 max-h-32 overflow-y-auto">
                        {refundLogs.slice(0, 5).map((rf) => (
                          <div
                            key={rf.id}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-200 flex items-center justify-between text-[11px]"
                          >
                            <div className="min-w-0 pr-2">
                              <span className="font-bold text-rose-800">{rf.id}</span> ·{' '}
                              <span className="text-stone-700">{rf.itemsSummary}</span>
                            </div>
                            <span className="font-bold text-rose-700 shrink-0 tabular-nums">
                              -{formatRupiah(rf.amount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Modal Cetak ke Dapur / Bar (gaya Olsera) */}
            {posShowKitchenModal && (() => {
              const configuredPrinters = loadPrinters();
              const stationDefs: Array<{ key: PrinterStation; label: string }> = [
                { key: 'BAR', label: 'BAR (Minuman / Coffee)' },
                { key: 'KITCHEN', label: 'KITCHEN / Dapur (Makanan)' },
                { key: 'CHECKER', label: 'CHECKER / Ceker' },
                { key: 'KASIR', label: 'KASIR' },
              ];
              const stationAddress = (st: PrinterStation) =>
                configuredPrinters.find((p) => p.station === st)?.address || 'TCP:192.168.110.67';
              const allChecked = stationDefs.every((s) => kitchenStations[s.key]);
              const selectedStations = stationDefs
                .filter((s) => kitchenStations[s.key])
                .map((s) => s.key);

              const handleConfirmHistoryKitchenPrint = () => {
                if (!kitchenTargetHistoryOrder) return;
                const ord = kitchenTargetHistoryOrder;
                setKitchenTargetHistoryOrder(null);
                setPosShowKitchenModal(false);
                if (selectedStations.length > 0) {
                  void handleDirectWifiPrint(ord, true, selectedStations, false);
                }
              };

              return (
                <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 no-print">
                  <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl border border-stone-200 space-y-4 text-xs">
                    <div className="flex items-center justify-between">
                      <h3 className="font-bold text-base text-stone-900">Cetak ke Dapur / Bar</h3>
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={allChecked}
                          onChange={(e) => {
                            const val = e.target.checked;
                            setKitchenStations({
                              KASIR: val,
                              BAR: val,
                              KITCHEN: val,
                              CHECKER: val,
                            });
                          }}
                          className="w-4 h-4 accent-emerald-700"
                        />
                        <span>Centang Semua</span>
                      </label>
                    </div>
                    <p className="text-[11px] text-stone-500">
                      {kitchenTargetHistoryOrder
                        ? `Pilih tujuan printer untuk pesanan #${kitchenTargetHistoryOrder.id} (jika dicentang semua, akan tercetak di semua stasiun):`
                        : targetOpenBillOrder
                        ? 'Tambahan item ditemukan. Pilih printer tujuan dan tentukan apakah ingin mencetak perubahan saja:'
                        : 'Pilih stasiun printer tujuan untuk mencetak tiket pesanan:'}
                    </p>
                    <div className="space-y-2 bg-stone-50 p-3 rounded-xl border border-stone-200">
                      {stationDefs.map((st) => (
                        <label key={st.key} className="flex items-center justify-between cursor-pointer">
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={kitchenStations[st.key]}
                              onChange={(e) =>
                                setKitchenStations({
                                  ...kitchenStations,
                                  [st.key]: e.target.checked,
                                })
                              }
                              className="w-4 h-4 accent-emerald-700"
                            />
                            <div>
                              <div className="font-bold text-stone-800">{st.label}</div>
                              <div className="text-[10px] font-mono text-stone-400">
                                {stationAddress(st.key)}
                              </div>
                            </div>
                          </div>
                        </label>
                      ))}
                    </div>
                    <div className="flex flex-col gap-1.5 pt-1">
                      {kitchenTargetHistoryOrder ? (
                        <button
                          type="button"
                          disabled={selectedStations.length === 0}
                          onClick={handleConfirmHistoryKitchenPrint}
                          className="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-bold uppercase text-[11px]"
                        >
                          Cetak ke {selectedStations.length} Printer Terpilih
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              submitKitchenOpenBill(true);
                              if (selectedStations.length > 0 && targetOpenBillOrder) {
                                void handleDirectWifiPrint(
                                  targetOpenBillOrder,
                                  true,
                                  selectedStations,
                                  false
                                );
                              }
                            }}
                            className="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold uppercase text-[11px]"
                          >
                            {targetOpenBillOrder
                              ? 'Cetak Perubahan Saja'
                              : `Cetak & Kirim (${selectedStations.length} Printer)`}
                          </button>
                          {targetOpenBillOrder && (
                            <button
                              type="button"
                              onClick={() => {
                                submitKitchenOpenBill(true);
                              }}
                              className="w-full py-2 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-800 font-bold uppercase text-[11px]"
                            >
                              Cetak Ulang Pesanan
                            </button>
                          )}
                        </>
                      )}
                      <div className="flex gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setKitchenTargetHistoryOrder(null);
                            setPosShowKitchenModal(false);
                          }}
                          className="flex-1 py-2 rounded-xl border border-stone-300 text-stone-600 font-semibold"
                        >
                          Batal
                        </button>
                        {!kitchenTargetHistoryOrder && (
                          <button
                            type="button"
                            onClick={() => submitKitchenOpenBill(false)}
                            className="flex-1 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold uppercase text-[11px]"
                          >
                            Tanpa Cetak
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Modal Gabung Open Bill (Merge Bills gaya Olsera) */}
            {showMergeModal && (
              <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 no-print">
                <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl border border-stone-200 space-y-4 text-xs">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-sm text-stone-900">
                      Pilih &amp; Gabung Beberapa Open Bill
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowMergeModal(false)}
                      className="text-stone-400 hover:text-stone-700"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="divide-y divide-stone-100 border border-stone-200 rounded-xl max-h-64 overflow-y-auto">
                    {unpaidOrders.map((ord) => {
                      const checked = mergeSelectedIds.includes(ord.id);
                      return (
                        <label
                          key={ord.id}
                          className="flex items-start gap-2.5 p-3 cursor-pointer hover:bg-emerald-50/40"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              setMergeSelectedIds((prev) =>
                                e.target.checked
                                  ? [...prev, ord.id]
                                  : prev.filter((id) => id !== ord.id)
                              );
                            }}
                            className="mt-0.5 w-4 h-4 accent-emerald-700"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between font-bold text-stone-900">
                              <span>
                                #{ord.id} · {ord.customer} ({ord.table})
                              </span>
                              <span className="text-emerald-800">{formatRupiah(ord.total)}</span>
                            </div>
                            <div className="text-[11px] text-stone-500 truncate">
                              {ord.items.map((it) => `${it.qty}x ${it.name}`).join(', ')}
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setShowMergeModal(false)}
                      className="flex-1 py-2.5 rounded-xl border border-stone-300 text-stone-700 font-semibold"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      disabled={mergeSelectedIds.length < 2}
                      onClick={() => {
                        const [targetId, ...sourceIds] = mergeSelectedIds;
                        const targetOrd = unpaidOrders.find((o) => o.id === targetId);
                        if (!targetOrd) return;
                        sourceIds.forEach((srcId) => {
                          const srcOrd = unpaidOrders.find((o) => o.id === srcId);
                          if (!srcOrd) return;
                          const cartMap: Record<string, number> = {};
                          const customList: Array<{ id: string; name: string; price: number; qty: number }> = [];
                          srcOrd.items.forEach((it) => {
                            if (state.menus.some((m) => m.id === it.menuId)) {
                              cartMap[it.menuId] = (cartMap[it.menuId] || 0) + it.qty;
                            } else {
                              customList.push({
                                id: it.menuId,
                                name: it.name,
                                price: it.price,
                                qty: it.qty,
                              });
                            }
                          });
                          onAppendOrderItems({
                            orderId: targetId,
                            cart: cartMap,
                            customItems: customList,
                            notes: `Gabungan dari #${srcOrd.id}`,
                            actorName,
                            actorRole: role,
                          });
                          onCancelOpenBill({
                            orderId: srcId,
                            actorName,
                            actorRole: role,
                          });
                        });
                        setShowMergeModal(false);
                        setTargetOpenBillId(targetId);
                      }}
                      className="flex-1 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-bold"
                    >
                      Gabung ({mergeSelectedIds.length} Bill)
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Modal Split Bill */}
            {splitTargetOrder && (
              <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 no-print">
                <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl border border-stone-200 space-y-4 text-xs">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-sm text-stone-900">
                      Split Bill #{splitTargetOrder.id}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setSplitTargetOrder(null)}
                      className="text-stone-400 hover:text-stone-700"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-[11px] text-stone-500">
                    Pilih item yang akan dipisahkan ke tagihan Open Bill baru:
                  </p>
                  <div className="divide-y divide-stone-100 border border-stone-200 rounded-xl max-h-56 overflow-y-auto">
                    {splitTargetOrder.items.map((it) => {
                      const checked = splitSelectedIds.includes(it.menuId);
                      return (
                        <label key={it.menuId} className="flex items-center justify-between p-3 cursor-pointer">
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setSplitSelectedIds((prev) =>
                                  e.target.checked
                                    ? [...prev, it.menuId]
                                    : prev.filter((id) => id !== it.menuId)
                                )
                              }
                              className="w-4 h-4 accent-emerald-700"
                            />
                            <span className="font-semibold text-stone-800">
                              {it.qty}x {it.name}
                            </span>
                          </div>
                          <span className="font-bold text-stone-700">
                            {formatRupiah(it.price * it.qty)}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setSplitTargetOrder(null)}
                      className="flex-1 py-2.5 rounded-xl border border-stone-300 text-stone-700 font-semibold"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      disabled={
                        splitSelectedIds.length === 0 ||
                        splitSelectedIds.length >= splitTargetOrder.items.length
                      }
                      onClick={() => {
                        const cartMap: Record<string, number> = {};
                        const customList: Array<{ id: string; name: string; price: number; qty: number }> = [];
                        splitTargetOrder.items
                          .filter((it) => splitSelectedIds.includes(it.menuId))
                          .forEach((it) => {
                            if (state.menus.some((m) => m.id === it.menuId)) {
                              cartMap[it.menuId] = it.qty;
                            } else {
                              customList.push({
                                id: it.menuId,
                                name: it.name,
                                price: it.price,
                                qty: it.qty,
                              });
                            }
                            onAdjustOpenBillItem({
                              orderId: splitTargetOrder.id,
                              menuId: it.menuId,
                              delta: -it.qty,
                              actorName,
                              actorRole: role,
                            });
                          });
                        onSubmitPosOrder({
                          cart: cartMap,
                          customerName: `${splitTargetOrder.customer} (Split)`,
                          table: splitTargetOrder.table,
                          payment: 'Open Bill (Belum Lunas)',
                          promoCode: 'NONE',
                          notes: `Split dari #${splitTargetOrder.id}`,
                          channel: 'POS Walk-in',
                          paymentStatus: 'UNPAID',
                          customItems: customList,
                          actorName,
                          actorRole: role,
                        });
                        setSplitTargetOrder(null);
                      }}
                      className="flex-1 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-bold"
                    >
                      Pisahkan ke Bill Baru
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Modal Pengembalian (Refund) / Batal Pesanan */}
            {refundTargetOrder && (() => {
              const selectedTotal =
                refundMode === 'partial'
                  ? refundTargetOrder.items
                      .filter((it) => refundSelectedIds.includes(it.menuId))
                      .reduce((s, it) => s + it.price * it.qty, 0)
                  : refundTargetOrder.total;
              return (
                <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 no-print">
                  <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl border border-stone-200 space-y-4 text-xs">
                    <div className="flex items-center justify-between">
                      <h3 className="font-bold text-sm text-stone-900">
                        Pengembalian / Batal #{refundTargetOrder.id}
                      </h3>
                      <button
                        type="button"
                        onClick={() => setRefundTargetOrder(null)}
                        className="text-stone-400 hover:text-stone-700"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="space-y-1.5">
                      {(
                        [
                          { id: 'full', label: 'Pengembalian Penuh' },
                          { id: 'partial', label: 'Pengembalian Sebagian' },
                          { id: 'cancel', label: 'Batal Pesanan' },
                        ] as const
                      ).map((opt) => (
                        <label
                          key={opt.id}
                          className="flex items-center gap-2.5 p-2.5 rounded-xl border border-stone-200 cursor-pointer hover:bg-rose-50/40"
                        >
                          <input
                            type="radio"
                            name="refund_mode"
                            checked={refundMode === opt.id}
                            onChange={() => setRefundMode(opt.id)}
                            className="accent-rose-600"
                          />
                          <span className="font-semibold text-stone-800">{opt.label}</span>
                        </label>
                      ))}
                    </div>
                    {refundMode === 'partial' && (
                      <div className="divide-y divide-stone-100 border border-stone-200 rounded-xl max-h-44 overflow-y-auto">
                        {refundTargetOrder.items.map((it) => (
                          <label
                            key={it.menuId}
                            className="flex items-center justify-between p-2.5 cursor-pointer"
                          >
                            <div className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={refundSelectedIds.includes(it.menuId)}
                                onChange={(e) =>
                                  setRefundSelectedIds((prev) =>
                                    e.target.checked
                                      ? [...prev, it.menuId]
                                      : prev.filter((id) => id !== it.menuId)
                                  )
                                }
                                className="w-4 h-4 accent-rose-600"
                              />
                              <span className="font-medium text-stone-800">
                                {it.qty}x {it.name}
                              </span>
                            </div>
                            <span className="font-bold text-stone-700">
                              {formatRupiah(it.price * it.qty)}
                            </span>
                          </label>
                        ))}
                      </div>
                    )}
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setRefundTargetOrder(null)}
                        className="flex-1 py-2.5 rounded-xl border border-stone-300 text-stone-700 font-semibold"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        disabled={selectedTotal <= 0}
                        onClick={() => {
                          const itemsText =
                            refundMode === 'partial'
                              ? refundTargetOrder.items
                                  .filter((it) => refundSelectedIds.includes(it.menuId))
                                  .map((it) => `${it.qty}x ${it.name}`)
                                  .join(', ')
                              : refundTargetOrder.items
                                  .map((it) => `${it.qty}x ${it.name}`)
                                  .join(', ');
                          onAddCashExpense({
                            type: 'EXPENSE',
                            category: 'Refund & Pembatalan',
                            flowGroup: 'OPERASIONAL',
                            desc: `Refund #${refundTargetOrder.id} (${refundMode}): ${itemsText}`,
                            amount: selectedTotal,
                            method: 'Kas Tunai',
                          });
                          const entry = {
                            id: `RF-${Date.now().toString().slice(-5)}`,
                            orderId: refundTargetOrder.id,
                            amount: selectedTotal,
                            mode: refundMode,
                            itemsSummary: itemsText,
                            time: new Date().toLocaleTimeString('id-ID', {
                              hour: '2-digit',
                              minute: '2-digit',
                            }),
                          };
                          const nextLogs = [entry, ...refundLogs].slice(0, 20);
                          setRefundLogs(nextLogs);
                          try {
                            localStorage.setItem('katendjo_refund_logs_v1', JSON.stringify(nextLogs));
                          } catch {
                            // ignore
                          }
                          setRefundTargetOrder(null);
                        }}
                        className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold"
                      >
                        Konfirmasi {formatRupiah(selectedTotal)}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Modal Peringatan Stok Habis */}
            {stockWarningMenu && (
              <div className="fixed inset-0 bg-black/55 z-[60] flex items-center justify-center p-4 no-print">
                <div className="bg-white rounded-2xl max-w-xs w-full p-5 shadow-2xl border border-stone-200 space-y-3 text-xs">
                  <div className="font-bold text-sm text-rose-700">Stok Menu Habis / Kosong</div>
                  <p className="text-stone-600">
                    Menu <strong>{stockWarningMenu.name}</strong> saat ini ditandai habis. Tetap lanjutkan input pesanan?
                  </p>
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setStockWarningMenu(null)}
                      className="flex-1 py-2 rounded-xl border border-stone-300 text-stone-700 font-semibold"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const m = stockWarningMenu;
                        setStockWarningMenu(null);
                        setItemDetailDraft({
                          menu: m,
                          variant: '',
                          qty: 1,
                          price: m.price,
                          discount: 0,
                          discountType: 'rp',
                          note: '',
                          dineIn: true,
                        });
                      }}
                      className="flex-1 py-2 rounded-xl bg-rose-600 text-white font-bold"
                    >
                      Tetap Lanjut
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Modal Pilihan Varian (Video 2: DINGIN / PANAS - Translucent Glass Style) */}
            {variantPickerMenu && (
              <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-[60] flex items-center justify-center p-4 no-print">
                <div className="bg-emerald-950/85 backdrop-blur-md text-white rounded-2xl max-w-xs w-full overflow-hidden shadow-2xl border border-white/20 text-xs">
                  <div className="px-4 py-3 border-b border-white/15 flex items-center justify-between">
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-emerald-300 font-semibold">
                        Pilih Varian
                      </div>
                      <div className="font-bold text-sm text-white">{variantPickerMenu.name}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setVariantPickerMenu(null)}
                      className="p-1 text-rose-400 hover:text-rose-300"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="p-4 space-y-2">
                    {(['DINGIN', 'PANAS'] as const).map((v) => {
                      const variantPrice = variantPickerMenu.variantPrices?.[v] ?? variantPickerMenu.price;
                      return (
                        <button
                          key={v}
                          type="button"
                          onClick={() => {
                            const m = variantPickerMenu;
                            setVariantPickerMenu(null);
                            setItemDetailDraft({
                              menu: m,
                              variant: v,
                              qty: 1,
                              price: variantPrice,
                              discount: 0,
                              discountType: 'rp',
                              note: '',
                              dineIn: true,
                            });
                          }}
                          className="w-full py-3 px-4 rounded-xl bg-white/10 border border-white/20 hover:bg-emerald-600/70 hover:border-emerald-400 font-bold text-white flex items-center justify-between transition"
                        >
                          <span>{v}</span>
                          <span className="text-emerald-200">{formatRupiah(variantPrice)}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Modal Detail Item Pesanan (Full-Height Right Drawer Transparan gaya Tablet Olsera) */}
            {itemDetailDraft && (
              <div className="fixed inset-0 bg-black/35 backdrop-blur-[1px] z-[60] flex justify-end no-print">
                <div className="bg-gradient-to-b from-emerald-900/90 to-emerald-950/95 backdrop-blur-md text-white w-full sm:w-[75%] md:w-[60%] lg:w-[52%] h-full flex flex-col justify-between shadow-2xl border-l border-white/20 text-xs">
                  {/* Top Tabs ala Olsera */}
                  <div className="px-5 pt-4 border-b border-white/15 flex items-center justify-between shrink-0">
                    <div className="flex items-center gap-6 text-xs sm:text-sm font-bold">
                      <span className="pb-3 border-b-2 border-emerald-300 text-white">
                        Item Pesanan
                      </span>
                      <span className="pb-3 text-white/55">
                        Resep ({itemDetailDraft.menu.recipe.length})
                      </span>
                      <span className="pb-3 text-white/55">Varian</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setItemDetailDraft(null)}
                      className="pb-2.5 text-rose-400 hover:text-rose-300"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="flex-1 overflow-y-auto p-6 space-y-6">
                    {/* Header Menu + Toggle DINE-IN */}
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-full bg-emerald-600/80 border border-white/25 text-white font-bold flex items-center justify-center shrink-0">
                          {itemDetailDraft.menu.name
                            .split(' ')
                            .slice(0, 2)
                            .map((w) => w[0]?.toUpperCase() || '')
                            .join('')}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-sm text-white truncate">
                            {itemDetailDraft.menu.name}
                          </div>
                          {itemDetailDraft.variant && (
                            <span className="inline-block px-2 py-0.5 rounded bg-white/15 border border-white/20 text-emerald-200 text-[10px] font-bold uppercase mt-0.5">
                              {itemDetailDraft.variant}
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setItemDetailDraft({
                            ...itemDetailDraft,
                            dineIn: !itemDetailDraft.dineIn,
                          })
                        }
                        className="inline-flex items-center gap-2 text-xs font-bold text-white shrink-0"
                      >
                        <span
                          className={`w-4 h-4 rounded-full border border-white/50 ${
                            itemDetailDraft.dineIn ? 'bg-white' : 'bg-transparent'
                          }`}
                        />
                        <span>{itemDetailDraft.dineIn ? 'DINE-IN' : 'TAKEAWAY'}</span>
                      </button>
                    </div>

                    {/* Harga & Qty dengan garis bawah transparan */}
                    <div className="grid grid-cols-12 gap-3 items-end">
                      <div className="col-span-5">
                        <label className="block text-[11px] text-white/65 mb-1">Harga</label>
                        <input
                          type="number"
                          min={0}
                          step={500}
                          value={itemDetailDraft.price}
                          onChange={(e) =>
                            setItemDetailDraft({
                              ...itemDetailDraft,
                              price: Math.max(0, Number(e.target.value)),
                            })
                          }
                          className="w-full py-1.5 bg-transparent border-b border-dotted border-white/40 focus:border-emerald-300 focus:outline-none font-bold text-sm text-white tabular-nums"
                        />
                      </div>
                      <div className="col-span-3">
                        <label className="block text-[11px] text-white/65 mb-1">Qty</label>
                        <input
                          type="number"
                          min={1}
                          value={itemDetailDraft.qty}
                          onChange={(e) =>
                            setItemDetailDraft({
                              ...itemDetailDraft,
                              qty: Math.max(1, Number(e.target.value) || 1),
                            })
                          }
                          className="w-full py-1.5 bg-transparent border-b border-white/40 focus:border-emerald-300 focus:outline-none font-bold text-sm text-white tabular-nums"
                        />
                      </div>
                      <div className="col-span-4 flex items-center justify-end">
                        <div className="inline-flex rounded-lg border border-white/40 overflow-hidden">
                          <button
                            type="button"
                            onClick={() =>
                              setItemDetailDraft({
                                ...itemDetailDraft,
                                qty: Math.max(1, itemDetailDraft.qty - 1),
                              })
                            }
                            className="w-10 h-8 bg-white/10 hover:bg-white/20 text-white font-bold text-sm border-r border-white/30"
                          >
                            -
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setItemDetailDraft({
                                ...itemDetailDraft,
                                qty: itemDetailDraft.qty + 1,
                              })
                            }
                            className="w-10 h-8 bg-white/10 hover:bg-white/20 text-white font-bold text-sm"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Diskon dengan toggle Rp / % */}
                    <div className="grid grid-cols-12 gap-3 items-end">
                      <div className="col-span-6" />
                      <div className="col-span-4">
                        <label className="block text-[11px] text-white/65 mb-1">Diskon</label>
                        <input
                          type="number"
                          min={0}
                          value={itemDetailDraft.discount}
                          onChange={(e) =>
                            setItemDetailDraft({
                              ...itemDetailDraft,
                              discount: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-full py-1.5 bg-transparent border-b border-white/40 focus:border-emerald-300 focus:outline-none font-bold text-sm text-white tabular-nums"
                        />
                      </div>
                      <div className="col-span-2 flex justify-end">
                        <button
                          type="button"
                          onClick={() =>
                            setItemDetailDraft({
                              ...itemDetailDraft,
                              discountType: itemDetailDraft.discountType === 'rp' ? 'pct' : 'rp',
                            })
                          }
                          className="px-2.5 py-1 rounded-full bg-white/15 border border-white/30 text-white font-bold text-[11px]"
                        >
                          {itemDetailDraft.discountType === 'rp' ? 'Rp' : '%'}
                        </button>
                      </div>
                    </div>

                    {/* Catatan */}
                    <div>
                      <label className="block text-[11px] text-white/65 mb-1">Catatan</label>
                      <input
                        type="text"
                        value={itemDetailDraft.note}
                        onChange={(e) =>
                          setItemDetailDraft({ ...itemDetailDraft, note: e.target.value })
                        }
                        placeholder="Tambahkan catatan (mis. kurang es, sambal pisah...)"
                        className="w-full py-2 bg-transparent border-b border-white/40 focus:border-emerald-300 focus:outline-none text-white placeholder-white/40"
                      />
                    </div>

                    {/* Tombol Pill Split / Batal */}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {itemDetailDraft.editingKey && (
                        <button
                          type="button"
                          onClick={() => {
                            const k = itemDetailDraft.editingKey!;
                            setPosCart((p) => {
                              const next = { ...p };
                              delete next[k];
                              return next;
                            });
                            setItemDetailDraft(null);
                          }}
                          className="px-4 py-1.5 rounded-full bg-rose-500 hover:bg-rose-600 text-white font-bold text-xs inline-flex items-center gap-1"
                        >
                          <X className="w-3.5 h-3.5" /> Hapus Item
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setItemDetailDraft(null)}
                        className="px-4 py-1.5 rounded-full bg-rose-500/90 hover:bg-rose-600 text-white font-bold text-xs inline-flex items-center gap-1"
                      >
                        <X className="w-3.5 h-3.5" /> Batal
                      </button>
                    </div>
                  </div>

                  {/* Tombol Simpan Penuh di Bawah ala Olsera */}
                  <button
                    type="button"
                    onClick={() => {
                      const d = itemDetailDraft;
                      const discPerUnit =
                        d.discountType === 'pct'
                          ? Math.round((d.price * Math.min(100, d.discount)) / 100)
                          : d.discount;
                      const effectivePrice = Math.max(0, d.price - discPerUnit);
                      const existingMeta = posItemMeta[d.menu.id];
                      const variantConflict =
                        !d.editingKey &&
                        (posCart[d.menu.id] || 0) > 0 &&
                        existingMeta?.variant !== d.variant;

                      if (effectivePrice === d.menu.price && !variantConflict) {
                        setPosCart((p) => ({
                          ...p,
                          [d.menu.id]: d.editingKey ? d.qty : (p[d.menu.id] || 0) + d.qty,
                        }));
                        setPosItemMeta((prev) => ({
                          ...prev,
                          [d.menu.id]: {
                            variant: d.variant,
                            note: d.note,
                            dineIn: d.dineIn,
                          },
                        }));
                      } else {
                        const cid = `custom_${d.menu.id}_${Date.now()}`;
                        const displayName = d.variant
                          ? `${d.menu.name} (${d.variant})`
                          : d.menu.name;
                        setCustomCartItems((prev) => [
                          ...prev,
                          { id: cid, name: displayName, price: effectivePrice, qty: d.qty },
                        ]);
                        setPosItemMeta((prev) => ({
                          ...prev,
                          [cid]: {
                            variant: d.variant,
                            note: d.note,
                            dineIn: d.dineIn,
                          },
                        }));
                      }
                      if (d.variant || d.note) {
                        const tag = `${d.menu.name}${d.variant ? ` (${d.variant})` : ''}${d.note ? `: ${d.note}` : ''}`;
                        setPosNotes((prev) => (prev ? `${prev}; ${tag}` : tag));
                      }
                      setItemDetailDraft(null);
                    }}
                    className="w-full py-4 bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-base shrink-0 transition"
                  >
                    Simpan
                  </button>
                </div>
              </div>
            )}

            {/* Modal Pengaturan Printer langsung dari Kasir POS */}
            {showPosPrinterModal && (
              <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 no-print">
                <div className="bg-stone-50 rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-5 shadow-2xl border border-stone-200 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-base text-stone-900 flex items-center gap-2">
                      <Printer className="w-4 h-4 text-emerald-700" />
                      Pengaturan Printer &amp; Perangkat Kasir
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowPosPrinterModal(false)}
                      className="p-1.5 rounded-full bg-white border border-stone-200 text-stone-500 hover:text-stone-800"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <PrinterSettingsPanel />
                </div>
              </div>
            )}
          </div>
        );
      })()}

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
                if (!expDesc.trim()) {
                  setExpFormError('Keterangan pengeluaran wajib diisi.');
                  return;
                }
                if (!Number.isFinite(expAmount) || expAmount < 1000) {
                  setExpFormError('Nominal minimal Rp1.000.');
                  return;
                }
                setExpFormError('');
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
                    setExpFormError('');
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
                    <span>Kategori belum bisa ditebak dari keterangan ini. Tulis lebih spesifik, misalnya nama bahan atau jenis tagihannya.</span>
                  </div>
                )}
                {expSuggestion && expSuggestion.confidence >= 0.35 && (() => {
                  const categoryDiffers = Boolean(
                    expSuggestion.appCategory &&
                      toPettyCashCategory(expSuggestion.appCategory) !== expCategory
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
                    <option value={PETTY_STOCK_CATEGORY}>Bahan Baku Habis Pakai (kas kecil)</option>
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
                    <option value="Tunai / Kas">Tunai — Kas Laci Kasir</option>
                    <option value="Tunai (Kas Pribadi / Owner)">Tunai — Kas Pribadi / Kas Owner</option>
                    <option value="QRIS">QRIS / E-Wallet</option>
                    <option value="Transfer Bank">Transfer Bank</option>
                  </select>
                </div>
              </div>

              {expMethod === 'Tunai (Kas Pribadi / Owner)' && (
                <div className="p-2.5 rounded-xl bg-amber-50/80 border border-amber-200 text-[11px] text-amber-900">
                  Dicatat sebagai pengeluaran operasional menggunakan dana <strong>Kas Pribadi / Kas Owner</strong> (bukan uang laci kasir).
                </div>
              )}

              <div>
                <label className="block font-semibold text-stone-700 mb-1">Nominal (Rp)</label>
                <input
                  type="number"
                  required
                  min={1000}
                  step={1000}
                  value={expAmount}
                  onChange={(e) => {
                    setExpAmount(Number(e.target.value));
                    setExpFormError('');
                  }}
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl font-bold"
                />
              </div>

              {expFormError && <p className="text-[11px] text-red-600">{expFormError}</p>}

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
                      <div className="text-[11px] text-stone-500 flex flex-wrap items-center gap-1.5">
                        <span>{l.category}</span>
                        <span>·</span>
                        <span
                          className={
                            l.method.includes('Pribadi') || l.method.includes('Owner')
                              ? 'px-1.5 py-0.2 rounded bg-amber-100 text-amber-900 font-semibold'
                              : ''
                          }
                        >
                          {l.method}
                        </span>
                        <span>· {l.time}</span>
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
            {unpaidOrders.length > 0 && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-[11px] flex items-center justify-between gap-2">
                <span>
                  Perhatian: Masih ada <strong>{unpaidOrders.length} Open Bill</strong> belum lunas senilai{' '}
                  <strong>
                    {formatRupiah(unpaidOrders.reduce((s, o) => s + o.total, 0))}
                  </strong>
                  .
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('UNPAID');
                    setSubTab('antrean');
                  }}
                  className="shrink-0 px-2.5 py-1 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700"
                >
                  Lihat Bill
                </button>
              </div>
            )}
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

      {/* Reservasi Meja & Catering */}
      {subTab === 'reservasi' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!rsvCustomer.trim() || !rsvEvent.trim()) return;
              onAddReservation({
                type: rsvType,
                customerName: rsvCustomer.trim(),
                phone: rsvPhone.trim() || '-',
                eventName: rsvEvent.trim(),
                eventDate: rsvDate,
                eventTime: rsvTime,
                tableOrArea: rsvArea,
                packageName: rsvPackage.trim() || 'Paket Custom',
                paxCount: Math.max(1, rsvPax),
                estimatedTotal: Math.max(0, rsvTotal),
                dpAmount: Math.max(0, rsvDp),
                status: rsvDp > 0 ? 'DP Masuk' : 'Booking',
                notes: rsvNotes.trim() || undefined,
              });
              setRsvCustomer('');
              setRsvPhone('');
              setRsvEvent('');
              setRsvNotes('');
            }}
            className="lg:col-span-5 bg-white p-5 rounded-2xl border border-stone-200/90 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-bold text-sm text-stone-900 flex items-center gap-2">
                <CalendarDays className="w-4 h-4 text-emerald-700" />
                Catat Reservasi / Catering
              </h3>
              <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold text-[11px]">
                {computeHMinus(rsvDate)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5 bg-stone-100 p-1 rounded-xl">
              {(['Reservasi Meja', 'Catering / Paket Acara'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setRsvType(t);
                    if (t === 'Catering / Paket Acara') {
                      setRsvArea('Antar ke Alamat (Catering)');
                      setRsvPackage('Paket Nasi Liwet Box (32rb/pax)');
                    } else {
                      setRsvArea('Lantai 2 (Area Nugas)');
                      setRsvPackage('Paket Prasmanan Sunda (35rb/pax)');
                    }
                  }}
                  className={`py-2 px-2 rounded-lg text-[11px] font-bold transition ${
                    rsvType === t
                      ? 'bg-emerald-700 text-white shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold text-stone-700 mb-1">Nama Pemesan</label>
                <input
                  type="text"
                  required
                  value={rsvCustomer}
                  onChange={(e) => setRsvCustomer(e.target.value)}
                  placeholder="Nama PIC / Pelanggan"
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">No. HP / WA</label>
                <input
                  type="text"
                  value={rsvPhone}
                  onChange={(e) => setRsvPhone(e.target.value)}
                  placeholder="0812-xxxx-xxxx"
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-stone-700 mb-1">
                Nama Kegiatan / Acara
              </label>
              <input
                type="text"
                required
                value={rsvEvent}
                onChange={(e) => setRsvEvent(e.target.value)}
                placeholder="Contoh: Arisan Keluarga, Rapat HIMA, Ulang Tahun"
                className="w-full px-3 py-2 border border-stone-300 rounded-xl"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold text-stone-700 mb-1">Tanggal Acara</label>
                <input
                  type="date"
                  required
                  value={rsvDate}
                  onChange={(e) => setRsvDate(e.target.value)}
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">Jam</label>
                <input
                  type="time"
                  required
                  value={rsvTime}
                  onChange={(e) => setRsvTime(e.target.value)}
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold text-stone-700 mb-1">Meja / Lokasi</label>
                <input
                  type="text"
                  value={rsvArea}
                  onChange={(e) => setRsvArea(e.target.value)}
                  placeholder="Meja / Area / Alamat"
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">Jumlah Paketan / Pax</label>
                <input
                  type="number"
                  min={1}
                  value={rsvPax}
                  onChange={(e) => setRsvPax(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-stone-700 mb-1">Paket Menu</label>
              <input
                type="text"
                value={rsvPackage}
                onChange={(e) => setRsvPackage(e.target.value)}
                placeholder="Contoh: Paket Nasi Liwet Box / Prasmanan / Coffee Break"
                className="w-full px-3 py-2 border border-stone-300 rounded-xl"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold text-stone-700 mb-1">Estimasi Total (Rp)</label>
                <input
                  type="number"
                  min={0}
                  step={10000}
                  value={rsvTotal}
                  onChange={(e) => setRsvTotal(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">DP Masuk (Rp)</label>
                <input
                  type="number"
                  min={0}
                  step={10000}
                  value={rsvDp}
                  onChange={(e) => setRsvDp(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                />
              </div>
            </div>

            <input
              type="text"
              value={rsvNotes}
              onChange={(e) => setRsvNotes(e.target.value)}
              placeholder="Catatan khusus (dekor, level pedas, proyektor...)"
              className="w-full px-3 py-2 border border-stone-300 rounded-xl"
            />

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold"
            >
              Simpan Jadwal Booking
            </button>
          </form>

          <div className="lg:col-span-7 bg-white p-5 rounded-2xl border border-stone-200/90 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-stone-100">
              <div>
                <h4 className="font-bold text-sm text-stone-900 flex items-center gap-2">
                  <UtensilsCrossed className="w-4 h-4 text-emerald-700" />
                  Daftar Reservasi Meja &amp; Pesanan Catering
                </h4>
                <p className="text-[11px] text-stone-500">
                  Pantau jadwal H-berapa, jumlah paketan, sisa pembayaran, dan status persiapan dapur.
                </p>
              </div>
              <div className="flex items-center gap-1 bg-stone-100 p-1 rounded-xl text-xs">
                {(['Semua', 'Reservasi Meja', 'Catering / Paket Acara'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setRsvFilter(f)}
                    className={`px-2.5 py-1 rounded-lg font-semibold transition ${
                      rsvFilter === f ? 'bg-stone-900 text-white' : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    {f === 'Catering / Paket Acara' ? 'Catering' : f}
                  </button>
                ))}
              </div>
            </div>

            {(() => {
              const list = (state.reservations || []).filter(
                (r) => rsvFilter === 'Semua' || r.type === rsvFilter
              );
              if (list.length === 0) {
                return (
                  <div className="py-12 text-center rounded-2xl border border-dashed border-stone-200 bg-stone-50/50 text-xs text-stone-500">
                    Belum ada jadwal reservasi atau pesanan catering. Tambahkan lewat form di sebelah kiri.
                  </div>
                );
              }
              return (
                <div className="space-y-3">
                  {list.map((r) => {
                    const hMinus = computeHMinus(r.eventDate);
                    const remaining = Math.max(0, r.estimatedTotal - r.dpAmount);
                    return (
                      <div
                        key={r.id}
                        className="p-4 rounded-2xl border border-stone-200 bg-stone-50/60 space-y-2.5 text-xs"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold text-stone-900">#{r.id}</span>
                              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                                {hMinus}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                  r.type === 'Catering / Paket Acara'
                                    ? 'bg-amber-100 text-amber-900'
                                    : 'bg-stone-200 text-stone-800'
                                }`}
                              >
                                {r.type}
                              </span>
                            </div>
                            <div className="font-bold text-sm text-stone-900">
                              {r.eventName} — {r.customerName}
                            </div>
                            <div className="text-[11px] text-stone-500">
                              {r.eventDate} pukul {r.eventTime} · {r.tableOrArea} · Kontak: {r.phone}
                            </div>
                          </div>
                          <select
                            value={r.status}
                            onChange={(e) =>
                              onUpdateReservationStatus(
                                r.id,
                                e.target.value as ReservationBooking['status']
                              )
                            }
                            className="px-2.5 py-1 rounded-xl border border-stone-300 bg-white text-[11px] font-semibold"
                          >
                            <option value="Booking">Booking</option>
                            <option value="DP Masuk">DP Masuk</option>
                            <option value="Dikonfirmasi">Dikonfirmasi</option>
                            <option value="Selesai">Selesai</option>
                            <option value="Batal">Batal</option>
                          </select>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-200/80 tabular-nums">
                          <div className="text-[11px] text-stone-700">
                            <strong>{r.paxCount} pax/paket</strong> · {r.packageName}
                            {r.notes ? <span className="text-stone-500"> · "{r.notes}"</span> : null}
                          </div>
                          <div className="text-right">
                            <span className="text-[11px] text-stone-500">
                              Total {formatRupiah(r.estimatedTotal)} · DP {formatRupiah(r.dpAmount)} ·{' '}
                            </span>
                            <strong className="text-emerald-800">
                              Sisa {formatRupiah(remaining)}
                            </strong>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Settlement Open Bill Modal */}
      {settleTargetOrder && (() => {
        const promo =
          settlePromo !== 'NONE'
            ? state.promos.find(
                (p) =>
                  p.code === settlePromo &&
                  p.active &&
                  settleTargetOrder.subtotal >= p.minSpend
              )
            : undefined;
        const discountAmt = promo
          ? Math.min(
              settleTargetOrder.subtotal,
              promo.type === 'PERCENT'
                ? Math.round((settleTargetOrder.subtotal * promo.value) / 100)
                : promo.value
            )
          : 0;
        const netTotal = Math.max(0, settleTargetOrder.subtotal - discountAmt);

        return (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl border border-stone-200 space-y-3.5 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-bold text-sm text-stone-900">
                    Pelunasan Open Bill #{settleTargetOrder.id}
                  </h3>
                  <p className="text-[11px] text-stone-500">
                    {settleTargetOrder.customer} · {settleTargetOrder.table}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSettleTargetOrder(null)}
                  className="px-2 py-1 rounded-lg bg-stone-100 text-stone-600 hover:bg-stone-200 font-semibold"
                >
                  Tutup
                </button>
              </div>

              <div className="max-h-36 overflow-y-auto rounded-xl border border-stone-200 bg-stone-50 p-3 space-y-1">
                {settleTargetOrder.items.map((it, idx) => (
                  <div key={idx} className="flex justify-between">
                    <span>
                      {it.qty}× {it.name}
                    </span>
                    <span className="font-semibold tabular-nums">
                      {formatRupiah(it.price * it.qty)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-2">
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">
                    Metode Pembayaran
                  </label>
                  <select
                    value={settleMethod}
                    onChange={(e) => setSettleMethod(e.target.value)}
                    className="w-full px-2.5 py-2 border border-stone-300 rounded-xl bg-white"
                  >
                    <option value="Tunai / Cash">Tunai / Cash</option>
                    <option value="QRIS (Di Kasir)">QRIS (Di Kasir)</option>
                    <option value="Transfer Bank">Transfer Bank</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">
                    Promo / Voucher (Opsional)
                  </label>
                  <select
                    value={settlePromo}
                    onChange={(e) => setSettlePromo(e.target.value)}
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
                </div>
              </div>

              <div className="bg-stone-100 p-3 rounded-xl space-y-1 tabular-nums">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>{formatRupiah(settleTargetOrder.subtotal)}</span>
                </div>
                <div className="flex justify-between text-emerald-700">
                  <span>Diskon</span>
                  <span>-{formatRupiah(discountAmt)}</span>
                </div>
                <div className="flex justify-between font-bold text-sm pt-1 border-t border-stone-200">
                  <span>Total Pelunasan</span>
                  <span>{formatRupiah(netTotal)}</span>
                </div>
              </div>

              {settleMethod === 'Tunai / Cash' && (() => {
                const effectivePaid = settleCashReceived === '' ? netTotal : settleCashReceived;
                const changeAmt = Math.max(0, effectivePaid - netTotal);
                const isShort = settleCashReceived !== '' && settleCashReceived < netTotal;
                return (
                  <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 space-y-2 tabular-nums">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="font-semibold text-stone-700">Uang Diterima (Tunai)</span>
                      <div className="flex flex-wrap items-center gap-1">
                        {[
                          { label: 'Pas', val: netTotal },
                          { label: '50rb', val: 50000 },
                          { label: '100rb', val: 100000 },
                          { label: '200rb', val: 200000 },
                          { label: '300rb', val: 300000 },
                          { label: '400rb', val: 400000 },
                          { label: '500rb', val: 500000 },
                        ].map((chip) => (
                          <button
                            key={chip.label}
                            type="button"
                            onClick={() => setSettleCashReceived(chip.val)}
                            className="px-2 py-0.5 rounded bg-white border border-stone-300 hover:bg-emerald-50 text-[10px] font-semibold"
                          >
                            {chip.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <input
                      type="number"
                      min={0}
                      step={1000}
                      value={settleCashReceived}
                      onChange={(e) =>
                        setSettleCashReceived(e.target.value === '' ? '' : Number(e.target.value))
                      }
                      placeholder={`Uang pas (${formatRupiah(netTotal)})`}
                      className="w-full px-3 py-2 border border-stone-300 rounded-xl bg-white font-bold text-stone-900"
                    />
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-stone-600 font-medium">Kembalian</span>
                      {isShort ? (
                        <span className="font-bold text-rose-600">
                          Kurang {formatRupiah(netTotal - (settleCashReceived || 0))}
                        </span>
                      ) : (
                        <span className="font-extrabold text-emerald-700">
                          {formatRupiah(changeAmt)}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })()}

              <button
                type="button"
                disabled={
                  settleMethod === 'Tunai / Cash' &&
                  settleCashReceived !== '' &&
                  settleCashReceived < netTotal
                }
                onClick={() => {
                  const paidCash =
                    settleMethod === 'Tunai / Cash'
                      ? settleCashReceived === ''
                        ? netTotal
                        : settleCashReceived
                      : netTotal;
                  const changeAmt = Math.max(0, paidCash - netTotal);
                  const ok = onSettleOrder({
                    orderId: settleTargetOrder.id,
                    payment: settleMethod,
                    promoCode: settlePromo,
                    actorName,
                    actorRole: role,
                  });
                  if (ok) {
                    if (settleMethod === 'Tunai / Cash') {
                      setReceiptCashMeta((prev) => ({
                        ...prev,
                        [settleTargetOrder.id]: { cashReceived: paidCash, changeAmount: changeAmt },
                      }));
                    }
                    const updatedOrd: Order = {
                      ...settleTargetOrder,
                      discount: discountAmt,
                      total: netTotal,
                      promoCode: promo ? promo.code : 'NONE',
                      payment: settleMethod,
                      paymentStatus: 'PAID',
                    };
                    setSettleTargetOrder(null);
                    setSettleCashReceived('');
                    setSettledSuccess({
                      order: updatedOrd,
                      payment: settleMethod,
                      total: netTotal,
                      discount: discountAmt,
                      cashReceived: settleMethod === 'Tunai / Cash' ? paidCash : undefined,
                      changeAmount: settleMethod === 'Tunai / Cash' ? changeAmt : undefined,
                    });
                  }
                }}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-stone-300 text-white font-bold"
              >
                Konfirmasi Lunas &amp; Masuk Kas
              </button>
            </div>
          </div>
        );
      })()}

      {/* Settlement Success Celebration Modal */}
      {settledSuccess && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 no-print">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border-2 border-emerald-300 text-center space-y-4">
            <div className="relative mx-auto w-16 h-16 flex items-center justify-center">
              <span className="absolute inset-0 rounded-full bg-emerald-400/30 animate-ping" />
              <span className="relative w-16 h-16 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center animate-bounce">
                <CheckCircle2 className="w-9 h-9" />
              </span>
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-extrabold text-stone-900">
                Selamat! Pembayaran Telah Lunas
              </h3>
              <p className="text-xs text-stone-600">
                Pesanan <strong>#{settledSuccess.order.id}</strong> ({settledSuccess.order.customer}) telah selesai dibayar via{' '}
                <strong>{settledSuccess.payment}</strong>.
              </p>
            </div>
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3.5 tabular-nums space-y-1.5">
              <div className="text-[11px] text-emerald-700 font-medium">Total Dibayar</div>
              <div className="text-2xl font-extrabold text-emerald-900">
                {formatRupiah(settledSuccess.total)}
              </div>
              {settledSuccess.discount > 0 && (
                <div className="text-[11px] text-emerald-700">
                  Hemat promo {formatRupiah(settledSuccess.discount)}
                </div>
              )}
              {typeof settledSuccess.cashReceived === 'number' && (
                <div className="pt-2 border-t border-emerald-200/80 text-xs space-y-0.5">
                  <div className="flex justify-between text-emerald-800">
                    <span>Uang Diterima</span>
                    <span className="font-bold">{formatRupiah(settledSuccess.cashReceived)}</span>
                  </div>
                  <div className="flex justify-between text-emerald-950 font-extrabold text-sm">
                    <span>Kembalian</span>
                    <span>{formatRupiah(settledSuccess.changeAmount ?? 0)}</span>
                  </div>
                </div>
              )}
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  const ord = settledSuccess.order;
                  setSettledSuccess(null);
                  setReceiptOrder(ord);
                }}
                className="flex-1 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <Printer className="w-4 h-4" /> Lihat &amp; Print Struk
              </button>
              <button
                type="button"
                onClick={() => setSettledSuccess(null)}
                className="px-4 py-2.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-semibold"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Receipt Modal */}
      {receiptOrder && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div
            id="pos-receipt-print"
            className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl border border-stone-200 space-y-3 font-mono text-xs"
          >
            <div className="text-center border-b border-dashed border-stone-300 pb-2 whitespace-pre-line">
              <div className="font-bold text-sm">
                {receiptIsKitchenTicket ? 'TIKET DAPUR / BAR' : state.settings.receiptHeader}
              </div>
              <div className="text-[10px] text-stone-500 mt-1">
                {receiptIsKitchenTicket ? `Printer: ${receiptOrder.payment}` : state.settings.address}
              </div>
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
              {receiptCashMeta[receiptOrder.id] && (
                <>
                  <div className="flex justify-between text-[11px]">
                    <span>Tunai Diterima</span>
                    <span>{formatRupiah(receiptCashMeta[receiptOrder.id].cashReceived)}</span>
                  </div>
                  <div className="flex justify-between text-[11px] font-bold">
                    <span>Kembalian</span>
                    <span>{formatRupiah(receiptCashMeta[receiptOrder.id].changeAmount)}</span>
                  </div>
                </>
              )}
            </div>
            <div className="text-center text-[10px] text-stone-500 border-t border-dashed border-stone-300 pt-2 whitespace-pre-line">
              {state.settings.receiptFooter}
              <div className="mt-1 font-semibold">{state.settings.wifiInfo}</div>
            </div>
            <div className="flex gap-2 pt-2 font-sans no-print">
              <button
                type="button"
                onClick={() => void handleDirectWifiPrint(receiptOrder, receiptIsKitchenTicket)}
                className="flex-1 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold"
              >
                Cetak Ulang
              </button>
              <button
                type="button"
                onClick={printReceiptOnly}
                className="py-2 px-3 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 font-semibold"
              >
                Print Browser
              </button>
              <button
                type="button"
                onClick={() => {
                  setReceiptOrder(null);
                  setReceiptIsKitchenTicket(false);
                }}
                className="py-2 px-3 rounded-xl bg-stone-200 text-stone-800 font-semibold"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmCancelBill !== null}
        tone="danger"
        title="Batalkan Open Bill Ini?"
        description="Pesanan ini akan dibatalkan dan stok bahan yang sudah terpotong akan dikembalikan. Tindakan ini tidak bisa dibatalkan setelah dikonfirmasi."
        confirmLabel="Ya, Batalkan Pesanan"
        onCancel={() => setConfirmCancelBill(null)}
        onConfirm={() => {
          if (confirmCancelBill) {
            const ok = onCancelOpenBill({
              orderId: confirmCancelBill,
              actorName,
              actorRole: role,
            });
            if (ok) {
              setTargetOpenBillId(null);
              setPosCart({});
              setPosNotes('');
            }
          }
          setConfirmCancelBill(null);
        }}
      />

      <ConfirmDialog
        open={confirmClearCart}
        tone="danger"
        title="Kosongkan Keranjang?"
        description="Semua item yang sudah dipilih di keranjang ini akan dihapus. Tindakan ini tidak bisa dibatalkan."
        confirmLabel="Ya, Kosongkan"
        onCancel={() => setConfirmClearCart(false)}
        onConfirm={() => {
          setPosCart({});
          setCustomCartItems([]);
          setPosNotes('');
          setPosPromo('NONE');
          setConfirmClearCart(false);
        }}
      />
    </div>
  );
}
