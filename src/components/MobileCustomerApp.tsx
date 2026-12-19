import React, { useMemo, useRef, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  Cookie,
  CupSoda,
  Flame,
  Gift,
  LayoutGrid,
  Leaf,
  LogIn,
  LogOut,
  Martini,
  MessageCircle,
  Milk,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Store,
  Tag,
  User,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { formatRupiah } from '../lib/accounting';
import { extractApiError, getCustomerToken, loginCustomer, logoutCustomer } from '../lib/apiClient';
import { DEFAULT_TABLES } from '../lib/tables';
import { MenuRecommendations } from './MenuRecommendations';
import { CustomerChat } from './CustomerChat';
import type { AppState, Customer, MenuItem } from '../types';

interface MobileCustomerAppProps {
  state: AppState;
  onSubmitOrder: (params: {
    cart: Record<string, number>;
    customerName: string;
    table: string;
    payment: string;
    promoCode: string;
    notes: string;
    channel: 'Mobile Self-Order';
    actorName: string;
    actorRole: 'PEMILIK';
    privacyConsent: boolean;
    customerId?: string;
    pointsToRedeem?: number;
    useWelcomeDiscount?: boolean;
  }) => string | null;
  onRegisterCustomer?: (params: {
    name: string;
    phone: string;
    segment: Customer['segment'];
    pin: string;
  }) => { ok: true; customer: Customer } | { ok: false; error: string };
  selectedTablePreset?: string;
  onOpenAdmin?: () => void;
}

const CATEGORY_META: Record<
  'Semua' | MenuItem['category'],
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  Semua: { label: 'Semua', icon: LayoutGrid },
  Coffee: { label: 'Coffee', icon: Coffee },
  'Milk Base': { label: 'Milk Base', icon: Milk },
  Juice: { label: 'Juice', icon: CupSoda },
  Mocktail: { label: 'Mocktail', icon: Martini },
  Tea: { label: 'Tea', icon: Leaf },
  Dessert: { label: 'Dessert', icon: Cookie },
  Makanan: { label: 'Makanan', icon: UtensilsCrossed },
};

export function MobileCustomerApp({
  state,
  onSubmitOrder,
  onRegisterCustomer,
  selectedTablePreset,
  onOpenAdmin,
}: MobileCustomerAppProps) {
  const [activeTab, setActiveTab] = useState<'menu' | 'orders'>('menu');
  const [category, setCategory] = useState<'Semua' | MenuItem['category']>('Semua');
  const [search, setSearch] = useState('');
  const [hideUnavailable, setHideUnavailable] = useState(false);
  const [showTableDropdown, setShowTableDropdown] = useState(false);
  const [sortBy, setSortBy] = useState<'default' | 'price-asc' | 'price-desc'>('default');
  const [showFilterPanel, setShowFilterPanel] = useState(false);
  const [promoIndex, setPromoIndex] = useState(0);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [orderSuccessBanner, setOrderSuccessBanner] = useState<{
    id: string;
    total: number;
  } | null>(null);
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [showConfirmOrder, setShowConfirmOrder] = useState(false);
  const submitLockRef = useRef(false);
  const [successOrder, setSuccessOrder] = useState<{
    id: string;
    payment: string;
    total: number;
    time: string;
  } | null>(null);

  // Pop-up Promosi & Akun Pelanggan
  const [showPromoPopup, setShowPromoPopup] = useState(true);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('register');
  const [loggedInCustomerId, setLoggedInCustomerId] = useState<string | null>(() => {
    try {
      return localStorage.getItem('dapoer_katendjo_customer_session_v1');
    } catch {
      return null;
    }
  });
  React.useEffect(() => {
    try {
      if (loggedInCustomerId) {
        localStorage.setItem('dapoer_katendjo_customer_session_v1', loggedInCustomerId);
      } else {
        localStorage.removeItem('dapoer_katendjo_customer_session_v1');
      }
    } catch {
      // ignore storage errors
    }
  }, [loggedInCustomerId]);
  const [sessionOrderIds, setSessionOrderIds] = useState<string[]>([]);
  const [authName, setAuthName] = useState('');
  const [authPhone, setAuthPhone] = useState('');
  const [authSegment, setAuthSegment] = useState<Customer['segment']>('Pelajar/Mahasiswa');
  const [authPin, setAuthPin] = useState('');
  const [authError, setAuthError] = useState('');

  const [useWelcomeDiscount, setUseWelcomeDiscount] = useState(true);
  const [pointsToRedeem, setPointsToRedeem] = useState(0);

  const CUSTOMER_TABLE_STORAGE_KEY = 'katendjo_customer_table_v1';
  const availableTables =
    state.tables && state.tables.length > 0 ? state.tables : DEFAULT_TABLES;
  const [customerName, setCustomerName] = useState('');
  const [tableLoc, setTableLoc] = useState(() => {
    if (selectedTablePreset) return selectedTablePreset;
    try {
      const saved = localStorage.getItem(CUSTOMER_TABLE_STORAGE_KEY);
      if (saved) return saved;
    } catch {
      // ignore storage errors
    }
    return availableTables[0]?.name || 'Meja 01 (Lt. 1 Indoor)';
  });
  const [paymentMethod, setPaymentMethod] = useState('QRIS (Di Kasir)');
  const [promoCode, setPromoCode] = useState('NONE');
  const [notes, setNotes] = useState('');
  const [privacyConsent, setPrivacyConsent] = useState(true);

  // Server hanya mengirim data lengkap akun yang login (token pelanggan); akun lain tanpa nama.
  const loggedInCustomer = useMemo(
    () =>
      (getCustomerToken() && state.customers.find((c) => c.id === loggedInCustomerId && c.name)) || null,
    [state.customers, loggedInCustomerId]
  );

  const visibleOrders = useMemo(() => {
    if (loggedInCustomer) {
      // Lewat ID akun, bukan nama, supaya pelanggan dengan nama sama tidak saling melihat pesanan.
      return state.orders.filter(
        (o) =>
          (o.channel === 'Mobile Self-Order' && o.customerId === loggedInCustomer.id) ||
          sessionOrderIds.includes(o.id)
      );
    }
    return state.orders.filter((o) => sessionOrderIds.includes(o.id));
  }, [state.orders, loggedInCustomer, sessionOrderIds]);

  React.useEffect(() => {
    if (selectedTablePreset) setTableLoc(selectedTablePreset);
  }, [selectedTablePreset]);

  React.useEffect(() => {
    if (!tableLoc) return;
    try {
      localStorage.setItem(CUSTOMER_TABLE_STORAGE_KEY, tableLoc);
    } catch {
      // ignore storage errors
    }
  }, [tableLoc]);

  const activePromos = useMemo(() => state.promos.filter((p) => p.active), [state.promos]);

  const filteredMenus = useMemo(() => {
    const result = state.menus.filter((item) => {
      const matchCat = category === 'Semua' || item.category === category;
      const q = search.toLowerCase();
      const matchSearch =
        item.name.toLowerCase().includes(q) || item.desc.toLowerCase().includes(q);
      const matchAvailability = !hideUnavailable || item.available;
      return matchCat && matchSearch && matchAvailability;
    });
    if (sortBy === 'price-asc') result.sort((a, b) => a.price - b.price);
    if (sortBy === 'price-desc') result.sort((a, b) => b.price - a.price);
    return result;
  }, [state.menus, category, search, hideUnavailable, sortBy]);

  const cartSummary = useMemo(() => {
    let totalItems = 0;
    let subtotal = 0;
    const detailedItems: Array<MenuItem & { qty: number }> = [];

    for (const [id, qty] of Object.entries(cart)) {
      if (qty <= 0) continue;
      const menu = state.menus.find((m) => m.id === id);
      if (!menu || !menu.available) continue;
      totalItems += qty;
      subtotal += menu.price * qty;
      detailedItems.push({ ...menu, qty });
    }

    const canUseWelcome =
      Boolean(loggedInCustomer && !loggedInCustomer.welcomeDiscountUsed) &&
      useWelcomeDiscount &&
      subtotal > 0;
    const welcomeDiscount = canUseWelcome ? Math.round(subtotal * 0.2) : 0;

    // Tidak bisa digabung dengan Voucher Promo (mis. MAHASISWA20)
    const promo = !canUseWelcome
      ? activePromos.find((p) => p.code === promoCode && subtotal >= p.minSpend)
      : undefined;
    let promoDiscount = 0;
    if (promo && subtotal > 0) {
      promoDiscount =
        promo.type === 'PERCENT' ? Math.round((subtotal * promo.value) / 100) : promo.value;
      promoDiscount = Math.min(subtotal, promoDiscount);
    }

    const availPts = loggedInCustomer ? loggedInCustomer.loyaltyPoints : 0;
    const clampedPts = Math.max(0, Math.min(availPts, pointsToRedeem));
    const remAfterPromo = Math.max(0, subtotal - promoDiscount - welcomeDiscount);
    const actualPtsUsed = Math.min(clampedPts, Math.ceil(remAfterPromo / 100));
    const pointsDiscount = Math.min(remAfterPromo, actualPtsUsed * 100);

    const discount = Math.min(subtotal, promoDiscount + welcomeDiscount + pointsDiscount);
    const finalTotal = Math.max(0, subtotal - discount);
    const earnedPoints = Math.floor(finalTotal / 1000);

    return {
      totalItems,
      subtotal,
      promoDiscount,
      welcomeDiscount,
      pointsDiscount,
      actualPtsUsed,
      canUseWelcome,
      discount,
      finalTotal,
      earnedPoints,
      detailedItems,
    };
  }, [cart, state.menus, activePromos, promoCode, loggedInCustomer, useWelcomeDiscount, pointsToRedeem]);

  const addItem = (id: string) => setCart((p) => ({ ...p, [id]: (p[id] || 0) + 1 }));
  const decItem = (id: string) =>
    setCart((p) => {
      const next = (p[id] || 0) - 1;
      if (next <= 0) {
        const copy = { ...p };
        delete copy[id];
        return copy;
      }
      return { ...p, [id]: next };
    });

  const handleCheckout = () => {
    if (submitLockRef.current) return;
    submitLockRef.current = true;
    setIsSubmittingOrder(true);
    const resolvedName = loggedInCustomer?.name || customerName.trim() || 'Pelanggan Meja';
    const orderId = onSubmitOrder({
      cart,
      customerName: resolvedName,
      table: tableLoc,
      payment: paymentMethod,
      promoCode,
      notes,
      channel: 'Mobile Self-Order',
      actorName: resolvedName,
      actorRole: 'PEMILIK',
      privacyConsent,
      customerId: loggedInCustomer?.id,
      pointsToRedeem: cartSummary.actualPtsUsed,
      useWelcomeDiscount: cartSummary.canUseWelcome,
    });
    if (orderId) {
      const paidTotal = cartSummary.finalTotal;
      setShowConfirmOrder(false);
      setSessionOrderIds((prev) => [orderId, ...prev]);
      setSuccessOrder({
        id: orderId,
        payment: paymentMethod,
        total: paidTotal,
        time: new Date().toLocaleString('id-ID', {
          day: '2-digit',
          month: '2-digit',
          year: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        }),
      });
      setCart({});
      setNotes('');
      setPointsToRedeem(0);
      setDrawerOpen(false);
      setActiveTab('menu');
      setOrderSuccessBanner({ id: orderId, total: paidTotal });
      setTimeout(() => {
        setOrderSuccessBanner((curr) => (curr?.id === orderId ? null : curr));
      }, 6000);
      setIsSubmittingOrder(false);
    } else {
      submitLockRef.current = false;
      setIsSubmittingOrder(false);
      setShowConfirmOrder(false);
    }
  };

  const openOrderDrawer = () => {
    submitLockRef.current = false;
    setDrawerOpen(true);
  };

  const orderFormFields = (
    <>
      {cartSummary.detailedItems.length === 0 ? (
        <div className="text-center py-8 text-stone-400">
          <Coffee className="w-8 h-8 mx-auto mb-2 opacity-50" />
          Keranjang masih kosong. Silakan pilih menu terlebih dahulu.
        </div>
      ) : (
        <div className="space-y-2">
          {cartSummary.detailedItems.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between bg-stone-50 p-2.5 rounded-xl border border-stone-200"
            >
              <div>
                <div className="font-semibold text-stone-800">{item.name}</div>
                <div className="text-[11px] text-stone-500 tabular-nums">
                  {formatRupiah(item.price)} × {item.qty}
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="font-bold text-stone-800 tabular-nums">
                  {formatRupiah(item.price * item.qty)}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => decItem(item.id)}
                    className="w-7 h-7 rounded-lg bg-stone-200 text-stone-800 flex items-center justify-center"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => addItem(item.id)}
                    className="w-7 h-7 rounded-lg bg-emerald-700 text-white flex items-center justify-center"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <MenuRecommendations
        cart={cart}
        menus={state.menus}
        onAdd={addItem}
        onSwap={(fromId, toId) => {
          decItem(fromId);
          addItem(toId);
        }}
      />

      <div className="pt-2 border-t border-stone-200 space-y-2.5">
        {loggedInCustomer ? (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="font-bold text-emerald-950 text-xs">
                  Member: {loggedInCustomer.name}
                </div>
                <div className="text-[11px] text-emerald-700">
                  Saldo Poin: <strong>{loggedInCustomer.loyaltyPoints} poin</strong> (senilai{' '}
                  {formatRupiah(loggedInCustomer.loyaltyPoints * 100)})
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowAuthModal(true);
                }}
                className="text-[11px] font-semibold text-emerald-800 underline"
              >
                Akun
              </button>
            </div>

            {!loggedInCustomer.welcomeDiscountUsed && (
              <label className="flex items-center justify-between gap-2 p-2 rounded-lg bg-white border border-emerald-200 cursor-pointer">
                <span className="text-[11px] font-semibold text-emerald-900 flex items-center gap-1.5">
                  <Gift className="w-3.5 h-3.5 text-emerald-700" />
                  Diskon Pengguna Baru 20% (1x)
                </span>
                <input
                  type="checkbox"
                  checked={useWelcomeDiscount}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setUseWelcomeDiscount(checked);
                    if (checked) setPromoCode('NONE');
                  }}
                  className="accent-emerald-700"
                />
              </label>
            )}

            {loggedInCustomer.loyaltyPoints > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-emerald-900">
                  Tukar Poin Jadi Diskon (1 Poin = Rp 100):
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[0, 50, 100, loggedInCustomer.loyaltyPoints]
                    .filter((v, idx, arr) => v <= loggedInCustomer.loyaltyPoints && arr.indexOf(v) === idx)
                    .map((pts) => (
                      <button
                        key={pts}
                        type="button"
                        onClick={() => setPointsToRedeem(pts)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                          pointsToRedeem === pts
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'bg-white text-emerald-800 border-emerald-200 hover:bg-emerald-100/60'
                        }`}
                      >
                        {pts === 0
                          ? 'Jangan Tukar'
                          : pts === loggedInCustomer.loyaltyPoints && pts > 100
                          ? `Semua (${pts} Poin)`
                          : `${pts} Poin (-${formatRupiah(pts * 100)})`}
                      </button>
                    ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200 flex items-center justify-between gap-2">
            <span className="text-[11px] text-emerald-900">
              <strong>Pelanggan baru?</strong> Daftar akun &amp; klaim <strong>Diskon 20%</strong>!
            </span>
            <button
              type="button"
              onClick={() => {
                setAuthMode('register');
                setShowAuthModal(true);
              }}
              className="px-2.5 py-1 rounded-lg bg-emerald-700 text-white text-[11px] font-semibold shrink-0"
            >
              Daftar / Masuk
            </button>
          </div>
        )}

        {!loggedInCustomer && (
          <div>
            <label className="block text-[11px] font-semibold text-stone-700 mb-1">
              Nama Pemesan
            </label>
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Contoh: Raka"
              className="w-full px-3 py-2 border border-stone-300 rounded-xl text-xs"
            />
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[11px] font-semibold text-stone-700 mb-1">
              Lokasi Duduk
            </label>
            <select
              value={tableLoc}
              onChange={(e) => setTableLoc(e.target.value)}
              className="w-full px-2.5 py-2 border border-stone-300 rounded-xl text-xs bg-white"
            >
              {availableTables.map((t) => (
                <option key={t.id} value={t.name}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-stone-700 mb-1">
              Metode Bayar
            </label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              className="w-full px-2.5 py-2 border border-stone-300 rounded-xl text-xs bg-white"
            >
              <option value="QRIS (Di Kasir)">QRIS (Di Kasir)</option>
              <option value="Tunai / Cash">Tunai / Cash</option>
              <option value="Transfer Bank">Transfer Bank</option>
            </select>
          </div>
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-stone-700 mb-1">
            Voucher Promo
          </label>
          <select
            value={cartSummary.canUseWelcome ? 'NONE' : promoCode}
            disabled={cartSummary.canUseWelcome}
            onChange={(e) => {
              setPromoCode(e.target.value);
              if (e.target.value !== 'NONE') setUseWelcomeDiscount(false);
            }}
            className="w-full px-2.5 py-2 border border-emerald-300 bg-emerald-50/50 disabled:opacity-50 rounded-xl text-xs font-medium text-emerald-900"
          >
            <option value="NONE">
              {cartSummary.canUseWelcome
                ? 'Tidak dapat digabung dengan Diskon Member Baru 20%'
                : 'Tidak Pakai Promo'}
            </option>
            {activePromos.map((p) => (
              <option key={p.code} value={p.code}>
                {p.code} — {p.title}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-stone-700 mb-1">
            Catatan (Opsional)
          </label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Sambal pisah, less ice..."
            className="w-full px-3 py-2 border border-stone-300 rounded-xl text-xs"
          />
        </div>
        <label className="flex items-center gap-2 text-[11px] text-stone-500">
          <input
            type="checkbox"
            checked={privacyConsent}
            onChange={(e) => setPrivacyConsent(e.target.checked)}
          />
          Simpan riwayat kunjungan untuk poin loyalty
        </label>
      </div>

      <div className="bg-stone-100 p-3 rounded-xl space-y-1 text-xs tabular-nums">
        <div className="flex justify-between text-stone-600">
          <span>Subtotal</span>
          <span>{formatRupiah(cartSummary.subtotal)}</span>
        </div>
        {cartSummary.promoDiscount > 0 && (
          <div className="flex justify-between text-emerald-700 font-medium">
            <span>Diskon Voucher</span>
            <span>- {formatRupiah(cartSummary.promoDiscount)}</span>
          </div>
        )}
        {cartSummary.welcomeDiscount > 0 && (
          <div className="flex justify-between text-emerald-700 font-medium">
            <span>Diskon Pengguna Baru (20%)</span>
            <span>- {formatRupiah(cartSummary.welcomeDiscount)}</span>
          </div>
        )}
        {cartSummary.pointsDiscount > 0 && (
          <div className="flex justify-between text-emerald-700 font-medium">
            <span>Tukar Poin ({cartSummary.actualPtsUsed} poin)</span>
            <span>- {formatRupiah(cartSummary.pointsDiscount)}</span>
          </div>
        )}
        {cartSummary.discount === 0 && (
          <div className="flex justify-between text-emerald-700 font-medium">
            <span>Diskon Promo</span>
            <span>- Rp 0</span>
          </div>
        )}
        <div className="flex justify-between font-bold text-sm text-stone-900 pt-1.5 border-t border-stone-200">
          <span>Total Pembayaran</span>
          <span>{formatRupiah(cartSummary.finalTotal)}</span>
        </div>
        <div className="text-[11px] text-emerald-700 text-right font-medium">
          +{cartSummary.earnedPoints} poin loyalitas dari pesanan ini
        </div>
      </div>
    </>
  );

  return (
    <div className="min-h-screen w-full bg-[#F4F7F6] flex flex-col">
      <div className="w-full flex-1 flex flex-col min-h-screen">
        {/* Header: branding + dine-in location + account */}
        <header className="relative z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200/70 px-4 sm:px-6 lg:px-8 xl:px-12 2xl:px-20 pt-3.5 pb-3">
          <div className="max-w-[1600px] mx-auto flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <img
                src="/logo-dapoer-katendjo.png"
                alt="Logo Dapoer Katendjo"
                className="w-10 h-10 rounded-2xl object-cover border border-emerald-200 shrink-0 shadow-2xs"
              />
              <div className="min-w-0 flex flex-col">
                <h1 className="font-bold text-sm text-slate-900 leading-none truncate">
                  {state.settings.name}
                </h1>
                <div className="relative -mt-0.5">
                  <button
                    type="button"
                    onClick={() => setShowTableDropdown((v) => !v)}
                    aria-label="Pilih lokasi duduk"
                    aria-expanded={showTableDropdown}
                    className="inline-flex items-center gap-0.5 max-w-[180px] sm:max-w-none text-left"
                  >
                    <span className="text-[11px] text-slate-500 truncate">{tableLoc}</span>
                    <ChevronDown
                      className={`w-3 h-3 text-slate-400 shrink-0 transition-transform ${
                        showTableDropdown ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {showTableDropdown && (
                    <>
                      <div className="fixed inset-0 z-30" onClick={() => setShowTableDropdown(false)} />
                      <div className="absolute left-0 top-full mt-2 w-56 max-h-72 overflow-y-auto bg-white rounded-2xl border border-slate-200 shadow-xl z-40 p-1.5 text-xs">
                        {availableTables.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                              setTableLoc(t.name);
                              setShowTableDropdown(false);
                            }}
                            className={`w-full text-left px-3 py-2 rounded-xl font-medium transition ${
                              t.name === tableLoc
                                ? 'bg-[#0B5D3B] text-white'
                                : 'text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {t.name}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {onOpenAdmin && (
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  title="Mode Staf / Kasir"
                  className="hidden sm:flex w-9 h-9 rounded-full bg-white border border-slate-200 hover:bg-slate-50 items-center justify-center text-slate-500 transition"
                >
                  <Store className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setAuthError('');
                  setShowAuthModal(true);
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 border transition ${
                  loggedInCustomer
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900 hover:bg-emerald-100'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <User className="w-3.5 h-3.5 text-[#0B5D3B]" />
                {loggedInCustomer ? (
                  <span className="truncate max-w-[110px]">
                    {loggedInCustomer.name.split(' ')[0]} · {loggedInCustomer.loyaltyPoints} Poin
                  </span>
                ) : (
                  <span>Masuk / Daftar</span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('orders')}
                title="Status Pesanan"
                className="relative w-9 h-9 rounded-full bg-white border border-slate-200 hover:bg-slate-50 flex items-center justify-center text-slate-700 transition"
              >
                <Clock className="w-4 h-4 text-[#0B5D3B]" />
                {visibleOrders.length > 0 && (
                  <span className="absolute -top-1 -right-1 bg-[#0B5D3B] text-white font-bold text-[9px] min-w-[16px] h-4 px-1 rounded-full flex items-center justify-center">
                    {visibleOrders.length}
                  </span>
                )}
              </button>
            </div>
          </div>
        </header>

        {/* Tabs */}
        <nav className="bg-white border-b border-stone-200 text-xs font-semibold sticky top-0 z-20" role="tablist">
          <div className="max-w-[1600px] mx-auto grid grid-cols-2 sm:flex sm:gap-4 sm:px-6 lg:px-8 xl:px-12 2xl:px-20">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'menu'}
              onClick={() => setActiveTab('menu')}
              className={`py-3 flex items-center justify-center gap-1.5 border-b-2 transition ${
                activeTab === 'menu'
                  ? 'border-emerald-700 text-emerald-800 bg-emerald-50/40'
                  : 'border-transparent text-stone-500 hover:text-stone-800'
              }`}
            >
              <UtensilsCrossed className="w-3.5 h-3.5" />
              <span>Menu</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'orders'}
              onClick={() => setActiveTab('orders')}
              className={`py-3 sm:px-4 flex items-center justify-center gap-1.5 border-b-2 transition ${
                activeTab === 'orders'
                  ? 'border-emerald-700 text-emerald-800 bg-emerald-50/40'
                  : 'border-transparent text-stone-500 hover:text-stone-800'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Status Pesanan</span>
            </button>
          </div>
        </nav>

        {activeTab === 'menu' ? (
            <main className="flex-1 w-full max-w-[1600px] mx-auto p-4 sm:px-6 lg:px-8 xl:px-12 2xl:px-20 space-y-4 pb-24">
              {orderSuccessBanner && (
                <div className="bg-emerald-700 text-white rounded-2xl px-4 py-3 shadow-lg flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className="w-5 h-5 text-emerald-200 shrink-0" />
                    <div>
                      <div className="font-bold">
                        Pesanan #{orderSuccessBanner.id} berhasil dikirim!
                      </div>
                      <div className="text-[11px] text-emerald-100">
                        Total {formatRupiah(orderSuccessBanner.total)} sedang disiapkan dapur.
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOrderSuccessBanner(null)}
                    className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white font-semibold shrink-0"
                  >
                    Tutup
                  </button>
                </div>
              )}

              {/* Promo Banner Carousel */}
              {activePromos.length > 0 && (() => {
                const idx = promoIndex % activePromos.length;
                const promo = activePromos[idx];
                const discountLabel =
                  promo.type === 'PERCENT' ? `${promo.value}% OFF` : `Hemat ${formatRupiah(promo.value)}`;
                return (
                  <div className="bg-gradient-to-r from-[#0B5D3B] to-[#0f7a4d] rounded-2xl text-white relative overflow-hidden">
                    <div key={promo.code} className="promo-slide-in">
                      <div className="relative z-10 p-4 sm:p-6 max-w-[70%] sm:max-w-[60%] space-y-1.5">
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider bg-[#A3E635] text-emerald-950 px-2.5 py-0.5 rounded-full">
                          <Tag className="w-3 h-3" /> Promo Spesial
                        </span>
                        <h2 className="font-extrabold text-base sm:text-xl leading-snug">{promo.title}</h2>
                        <p className="font-extrabold text-2xl sm:text-3xl leading-none">{discountLabel}</p>
                        <p className="text-[11px] sm:text-xs text-emerald-100/90">
                          {promo.subtitle} · Kode: <strong>{promo.code}</strong>
                        </p>
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setPromoCode(promo.code);
                              setUseWelcomeDiscount(false);
                              openOrderDrawer();
                            }}
                            className="px-3.5 py-1.5 rounded-full bg-white text-[#0B5D3B] font-bold text-xs hover:bg-emerald-50 transition inline-flex items-center gap-1"
                          >
                            Lihat Detail →
                          </button>
                        </div>
                      </div>
                      <img
                        src={promo.bannerImage || '/images/kopi-susu.svg'}
                        alt={promo.title}
                        className="absolute inset-y-0 right-0 w-2/3 sm:w-1/2 h-full object-cover"
                        style={{
                          maskImage: 'linear-gradient(to right, transparent, black 35%)',
                          WebkitMaskImage: 'linear-gradient(to right, transparent, black 35%)',
                        }}
                      />
                    </div>
                    <div className="absolute inset-0 bg-gradient-to-r from-[#0B5D3B] via-[#0B5D3B]/40 to-transparent pointer-events-none" />

                    {activePromos.length > 1 && (
                      <>
                        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 z-10">
                          {activePromos.map((p, i) => (
                            <button
                              key={p.code}
                              type="button"
                              aria-label={`Promo ${i + 1}`}
                              aria-pressed={i === idx}
                              onClick={() => setPromoIndex(i)}
                              className={`h-1.5 rounded-full transition-all ${
                                i === idx ? 'w-5 bg-white' : 'w-1.5 bg-white/40'
                              }`}
                            />
                          ))}
                        </div>
                        <div className="absolute bottom-3 right-3 flex items-center gap-1.5 z-10">
                          <button
                            type="button"
                            aria-label="Promo sebelumnya"
                            onClick={() =>
                              setPromoIndex((i) => (i - 1 + activePromos.length) % activePromos.length)
                            }
                            className="w-7 h-7 rounded-full bg-white/90 hover:bg-white text-[#0B5D3B] flex items-center justify-center transition"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label="Promo berikutnya"
                            onClick={() => setPromoIndex((i) => (i + 1) % activePromos.length)}
                            className="w-7 h-7 rounded-full bg-white/90 hover:bg-white text-[#0B5D3B] flex items-center justify-center transition"
                          >
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })()}

              {/* Search & quick filter */}
              <div className="flex items-center gap-2 relative">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari menu favoritmu..."
                    aria-label="Cari menu"
                    className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200/90 rounded-full text-xs shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#0B5D3B]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setShowFilterPanel((v) => !v)}
                  title="Filter &amp; urutkan menu"
                  aria-expanded={showFilterPanel}
                  aria-pressed={hideUnavailable || sortBy !== 'default'}
                  className={`shrink-0 w-10 h-10 rounded-full border flex items-center justify-center transition ${
                    hideUnavailable || sortBy !== 'default'
                      ? 'bg-[#0B5D3B] border-[#0B5D3B] text-white'
                      : 'bg-white border-slate-200/90 text-slate-500 hover:bg-slate-50'
                  }`}
                >
                  <SlidersHorizontal className="w-4 h-4" />
                </button>

                {showFilterPanel && (
                  <>
                    <div className="fixed inset-0 z-30" onClick={() => setShowFilterPanel(false)} />
                    <div className="absolute right-0 top-full mt-2 w-64 bg-white rounded-2xl border border-slate-200 shadow-xl z-40 p-3 space-y-3 text-xs">
                      <div>
                        <div className="font-bold text-slate-900 mb-1.5">Urutkan</div>
                        <div className="flex flex-col gap-1">
                          {(
                            [
                              { key: 'default', label: 'Rekomendasi' },
                              { key: 'price-asc', label: 'Harga Termurah' },
                              { key: 'price-desc', label: 'Harga Termahal' },
                            ] as const
                          ).map((opt) => (
                            <button
                              key={opt.key}
                              type="button"
                              aria-pressed={sortBy === opt.key}
                              onClick={() => setSortBy(opt.key)}
                              className={`text-left px-2.5 py-1.5 rounded-lg transition ${
                                sortBy === opt.key
                                  ? 'bg-emerald-50 text-emerald-700 font-bold'
                                  : 'text-slate-600 hover:bg-slate-50'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <label className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 cursor-pointer">
                        <span className="font-semibold text-slate-700">
                          Hanya tampilkan menu tersedia
                        </span>
                        <input
                          type="checkbox"
                          checked={hideUnavailable}
                          onChange={(e) => setHideUnavailable(e.target.checked)}
                          className="accent-emerald-700"
                        />
                      </label>
                    </div>
                  </>
                )}
              </div>

              {/* Category Pills */}
              <div className="flex items-center gap-2 overflow-x-auto md:flex-wrap no-scrollbar pb-0.5">
                {(Object.keys(CATEGORY_META) as Array<'Semua' | MenuItem['category']>).map((cat) => {
                  const meta = CATEGORY_META[cat];
                  const Icon = meta.icon;
                  const isActive = category === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setCategory(cat)}
                      className={`px-3.5 py-1.5 rounded-full text-xs whitespace-nowrap transition inline-flex items-center gap-1.5 ${
                        isActive
                          ? 'font-bold bg-[#0B5D3B] text-white shadow-xs'
                          : 'font-medium bg-white border border-slate-200/90 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{meta.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Section Heading */}
              <div className="flex items-center justify-between px-0.5">
                <h3 className="font-bold text-sm text-slate-900 border-l-4 border-[#0B5D3B] pl-2.5">
                  {category === 'Semua' ? 'Menu Favorit' : `Menu ${category}`}
                </h3>
                <div className="flex items-center gap-2 text-[11px] text-slate-500">
                  <span>{filteredMenus.length} menu</span>
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      className="text-[#0B5D3B] font-semibold hover:underline"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>

              {filteredMenus.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
                  Tidak ada menu yang cocok dengan kata kunci &ldquo;{search}&rdquo;.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
                  {filteredMenus.map((item) => {
                    const qty = cart[item.id] || 0;
                    const etalaseItem =
                      item.stockMode === 'ETALASE_BATCH'
                        ? (state.etalase || []).find((e) => e.menuId === item.id)
                        : undefined;
                    const etalaseAvail = etalaseItem
                      ? Math.max(0, etalaseItem.cookedQty - etalaseItem.soldQty - etalaseItem.wasteQty)
                      : 0;
                    return (
                      <div
                        key={item.id}
                        className={`bg-white rounded-2xl shadow-2xs overflow-hidden flex flex-col justify-between transition ${
                          !item.available ? 'opacity-55' : 'hover:shadow-md'
                        }`}
                      >
                        <div>
                          <div className="relative h-28 sm:h-32 bg-slate-50 overflow-hidden">
                            <img src={item.image} alt={item.name} className="w-full h-full object-cover" />
                            {item.badge && (
                              <span className="absolute top-2 left-2 bg-[#0B5D3B]/90 backdrop-blur-xs text-white text-[10px] font-semibold px-2 py-0.5 rounded-full">
                                {item.badge}
                              </span>
                            )}
                            <span className="absolute bottom-2 right-2 bg-white/90 text-slate-700 text-[9px] font-semibold px-1.5 py-0.5 rounded-md border border-slate-200/70">
                              {item.stockMode === 'ETALASE_BATCH'
                                ? etalaseAvail > 0
                                  ? `Etalase · ${etalaseAvail}`
                                  : `${item.category}`
                                : item.category}
                            </span>
                            {!item.available && (
                              <span className="absolute inset-0 bg-slate-900/65 text-white font-semibold text-xs flex items-center justify-center">
                                Habis
                              </span>
                            )}
                          </div>
                          <div className="p-3">
                            <h3 className="font-bold text-xs text-slate-900 leading-snug line-clamp-1">
                              {item.name}
                            </h3>
                            <p className="text-[11px] text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                              {item.desc}
                            </p>
                          </div>
                        </div>
                        <div className="px-3 pb-3 pt-1 flex items-center justify-between gap-2">
                          <span className="font-extrabold text-xs text-[#0B5D3B] tabular-nums">
                            {formatRupiah(item.price)}
                          </span>
                          {item.available ? (
                            qty === 0 ? (
                              <button
                                type="button"
                                onClick={() => addItem(item.id)}
                                className="px-2.5 py-1.5 rounded-full bg-[#0B5D3B] hover:bg-emerald-800 active:scale-95 text-white flex items-center gap-1 text-[10px] font-bold transition shadow-2xs shrink-0"
                              >
                                <Plus className="w-3.5 h-3.5" /> Tambah
                              </button>
                            ) : (
                              <div className="flex items-center gap-1.5 bg-emerald-50 border border-emerald-300 rounded-full px-1.5 py-0.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => decItem(item.id)}
                                  className="w-5 h-5 rounded-full bg-white text-emerald-900 flex items-center justify-center"
                                >
                                  <Minus className="w-3 h-3" />
                                </button>
                                <span className="text-xs font-bold text-emerald-900 tabular-nums">{qty}</span>
                                <button
                                  type="button"
                                  onClick={() => addItem(item.id)}
                                  className="w-5 h-5 rounded-full bg-[#0B5D3B] text-white flex items-center justify-center"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>
                            )
                          ) : (
                            <span className="text-[10px] text-red-600 font-semibold shrink-0">Habis</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </main>
          ) : (
            /* Order Status View */
            <main className="flex-1 min-w-0 w-full max-w-[1600px] mx-auto p-4 sm:px-6 lg:px-8 xl:px-12 2xl:px-20 space-y-3 pb-28 lg:pb-10">
              {cartSummary.totalItems > 0 && (
                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-2.5 text-xs">
                  <div>
                    <div className="font-bold text-amber-950">
                      Draft Keranjang Belum Dikirim ({cartSummary.totalItems} item ·{' '}
                      {formatRupiah(cartSummary.finalTotal)})
                    </div>
                    <p className="text-[11px] text-amber-800">
                      Item yang masih dipilih di keranjang belum masuk dapur sampai Anda klik{' '}
                      <strong>Kirim Pesanan</strong>.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setCart({})}
                      className="px-3 py-1.5 rounded-xl bg-white border border-amber-300 text-amber-900 font-semibold hover:bg-amber-100"
                    >
                      Batalkan Draft
                    </button>
                    <button
                      type="button"
                      onClick={openOrderDrawer}
                      className="px-3 py-1.5 rounded-xl bg-[#0B5D3B] text-white font-bold hover:bg-emerald-800"
                    >
                      Buka &amp; Kirim
                    </button>
                  </div>
                </div>
              )}
              <div className="bg-white border border-stone-200 rounded-xl p-3 text-xs text-stone-700 flex items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-stone-900">Lacak Pesanan Real-Time</p>
                  <p className="text-[11px] text-stone-500 mt-0.5">
                    Status diperbarui otomatis oleh kasir & dapur kami.
                  </p>
                </div>
                <a
                  href={state.settings.socialLinks.whatsappOrder}
                  target="_blank"
                  rel="noreferrer"
                  className="shrink-0 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>WhatsApp</span>
                </a>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {visibleOrders.length === 0 ? (
                  <div className="bg-white p-6 rounded-2xl border border-stone-200 text-center space-y-2 md:col-span-2">
                    <Clock className="w-7 h-7 mx-auto text-stone-400" />
                    <p className="text-xs font-semibold text-stone-700">
                      {loggedInCustomer
                        ? `Belum ada riwayat pesanan untuk akun ${loggedInCustomer.name}.`
                        : 'Belum ada pesanan Anda di sesi ini.'}
                    </p>
                    <p className="text-[11px] text-stone-500">
                      Silakan pilih menu untuk memesan, atau masuk akun untuk melihat riwayat pesanan Anda.
                    </p>
                  </div>
                ) : (
                  visibleOrders.map((order) => {
                    const badgeStyle =
                      order.status === 'Selesai'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : order.status === 'Diproses'
                        ? 'bg-blue-50 text-blue-700 border-blue-200'
                        : 'bg-amber-50 text-amber-700 border-amber-200';
                    const StatusIcon =
                      order.status === 'Selesai'
                        ? CheckCircle2
                        : order.status === 'Diproses'
                        ? Flame
                        : Clock;
                    const displayOrderId = order.id.startsWith('#') ? order.id : `#${order.id}`;
                    return (
                      <div
                        key={order.id}
                        className="bg-white p-3.5 rounded-2xl border border-stone-200 space-y-2"
                      >
                        <div className="flex items-center justify-between border-b border-stone-100 pb-2">
                          <div>
                            <span className="font-bold text-xs text-stone-900">{displayOrderId}</span>
                            <span className="text-[11px] text-stone-400 ml-2">{order.time}</span>
                          </div>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border inline-flex items-center gap-1 ${badgeStyle}`}
                          >
                            <StatusIcon className="w-3 h-3" />
                            {order.status}
                          </span>
                        </div>
                        <div className="text-xs text-stone-600">
                          <div className="font-semibold text-stone-800">
                            {order.customer} · {order.table}
                          </div>
                          <ul className="mt-1 space-y-0.5 text-stone-600">
                            {order.items.map((i, idx) => (
                              <li key={idx}>
                                {i.qty}× {i.name}
                              </li>
                            ))}
                          </ul>
                        </div>
                        <div className="pt-1.5 border-t border-stone-100 flex items-center justify-between text-xs">
                          <span className="text-[11px] text-stone-500">{order.payment}</span>
                          <span className="font-bold text-sm text-emerald-800 tabular-nums">
                            {formatRupiah(order.total)}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </main>
          )}

        {/* Floating Cart Bar */}
        <div className="fixed bottom-0 left-0 right-0 z-30 pointer-events-none">
          <div className="max-w-lg md:max-w-2xl mx-auto p-3 pointer-events-auto">
            <div className="w-full py-2.5 px-3.5 rounded-2xl bg-[#0B5D3B] text-white flex items-center justify-between gap-3 shadow-xl border border-emerald-700/40">
              <button
                type="button"
                onClick={openOrderDrawer}
                className="flex items-center gap-3 text-left flex-1 min-w-0"
              >
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <ShoppingBag className="w-4 h-4 text-emerald-200 shrink-0" />
                  <span>Keranjang ({cartSummary.totalItems})</span>
                </div>
                <span className="text-white/30">|</span>
                <span className="font-extrabold text-xs sm:text-sm tabular-nums truncate">
                  {formatRupiah(cartSummary.finalTotal)}
                </span>
              </button>
              <button
                type="button"
                onClick={openOrderDrawer}
                className="px-3.5 py-2 rounded-xl bg-white hover:bg-emerald-50 text-[#0B5D3B] font-bold text-xs shrink-0 transition"
              >
                Pesan Sekarang →
              </button>
            </div>
          </div>
        </div>

        <CustomerChat
          cart={cart}
          onAddToCart={(items) =>
            setCart((prev) => {
              const next = { ...prev };
              for (const item of items) next[item.menuId] = (next[item.menuId] || 0) + item.qty;
              return next;
            })
          }
        />

        {/* Checkout Sheet (Bottom sheet on Mobile, Centered Modal on Tablet/Desktop) */}
        {drawerOpen && (
          <div className="fixed inset-0 bg-black/50 z-40 flex flex-col justify-end sm:items-center sm:justify-center sm:p-4">
            <div className="bg-white rounded-t-3xl sm:rounded-3xl max-w-lg w-full mx-auto max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
              <div className="px-4 py-3.5 border-b border-stone-200 flex items-center justify-between bg-stone-50">
                <h3 className="font-bold text-sm text-stone-900 flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4 text-emerald-700" />
                  Detail Pesanan
                </h3>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="w-8 h-8 rounded-full bg-stone-200 text-stone-700 flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 overflow-y-auto space-y-3.5 flex-1 text-xs">{cartSummary.detailedItems.length > 0 && (<div className="flex items-center justify-between bg-amber-50/70 border border-amber-200 rounded-xl px-3 py-2 mb-2"><span className="text-[11px] text-amber-900 font-medium">Belum dikirim ke dapur</span><button type="button" onClick={() => setCart({})} className="text-[11px] font-bold text-rose-700 hover:underline">Kosongkan Keranjang</button></div>)}{orderFormFields}</div>

              <div className="p-3.5 bg-white border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setShowConfirmOrder(true)}
                  disabled={cartSummary.detailedItems.length === 0 || isSubmittingOrder}
                  className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold text-xs sm:text-sm transition inline-flex items-center justify-center gap-2"
                >
                  {isSubmittingOrder && (
                    <span className="w-3.5 h-3.5 rounded-full border-2 border-white/40 border-t-white animate-spin" />
                  )}
                  {isSubmittingOrder ? 'Mengirim Pesanan…' : 'Kirim Pesanan'}
                </button>
              </div>
            </div>
          </div>
        )}
        {/* Pop-up Konfirmasi Sebelum Kirim Pesanan */}
        {showConfirmOrder && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl max-w-sm w-full shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
              <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between bg-stone-50 shrink-0">
                <h3 className="font-bold text-sm text-stone-900 flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4 text-emerald-700" />
                  Konfirmasi Pesanan
                </h3>
                <button
                  type="button"
                  onClick={() => setShowConfirmOrder(false)}
                  className="w-8 h-8 rounded-full bg-stone-200 text-stone-700 flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto text-xs space-y-3">
                <p className="text-stone-500">
                  Periksa kembali pesananmu sebelum dikirim ke dapur & kasir.
                </p>
                <div className="bg-stone-50 rounded-2xl p-3.5 space-y-2">
                  {cartSummary.detailedItems.map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-2">
                      <span className="text-stone-700">
                        {item.name} <span className="text-stone-400">×{item.qty}</span>
                      </span>
                      <span className="font-semibold text-stone-900 shrink-0">
                        {formatRupiah(item.price * item.qty)}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-stone-500">Lokasi Duduk</span>
                    <span className="font-semibold text-stone-900">{tableLoc}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-stone-500">Metode Bayar</span>
                    <span className="font-semibold text-stone-900">{paymentMethod}</span>
                  </div>
                  <div className="h-px bg-stone-200" />
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-stone-900">Total Bayar</span>
                    <span className="font-extrabold text-emerald-700">
                      {formatRupiah(cartSummary.finalTotal)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-4 border-t border-stone-200 flex gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowConfirmOrder(false)}
                  className="flex-1 py-3 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold text-xs sm:text-sm transition"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleCheckout}
                  disabled={isSubmittingOrder}
                  className="flex-1 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold text-xs sm:text-sm transition"
                >
                  Ya, Kirim Pesanan
                </button>
              </div>
            </div>
          </div>
        )}
        {/* Pop-up Konfirmasi Pesanan Berhasil */}
        {successOrder && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl max-w-sm w-full p-6 text-center shadow-2xl">
              <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-emerald-100 flex items-center justify-center">
                <CheckCircle2 className="w-9 h-9 text-emerald-600" />
              </div>
              <h3 className="font-extrabold text-base text-stone-900 mb-1">
                Pesanan Berhasil Dikirim!
              </h3>
              <p className="text-xs text-stone-500 mb-5">
                Pesananmu sudah masuk ke antrean dapur & kasir.
              </p>
              <div className="text-left bg-stone-50 rounded-2xl p-4 space-y-2.5 text-xs mb-5">
                <div className="flex items-center justify-between">
                  <span className="text-stone-500">ID Pesanan</span>
                  <span className="font-bold text-stone-900">#{successOrder.id}</span>
                </div>
                <div className="h-px bg-stone-200" />
                <div className="flex items-center justify-between">
                  <span className="text-stone-500">Metode Bayar</span>
                  <span className="font-semibold text-stone-900">{successOrder.payment}</span>
                </div>
                <div className="h-px bg-stone-200" />
                <div className="flex items-center justify-between">
                  <span className="text-stone-500">Waktu</span>
                  <span className="font-semibold text-stone-900">{successOrder.time}</span>
                </div>
                <div className="h-px bg-stone-200" />
                <div className="flex items-center justify-between">
                  <span className="text-stone-500">Total</span>
                  <span className="font-extrabold text-emerald-700">
                    {formatRupiah(successOrder.total)}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSuccessOrder(null);
                  setActiveTab('orders');
                  window.scrollTo({ top: 0 });
                }}
                className="w-full py-3 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-bold text-xs sm:text-sm transition"
              >
                Lihat Status Pesanan
              </button>
            </div>
          </div>
        )}
        {/* Pop-up Poster PNG Promosi (bersih & minimalis) */}
        {showPromoPopup && (
          <div className="fixed inset-0 bg-black/65 backdrop-blur-xs z-50 flex items-center justify-center p-4">
            <div className="relative w-full max-w-[330px] rounded-3xl overflow-hidden shadow-2xl border border-emerald-400/30 bg-[#064e3b]">
              <button
                type="button"
                onClick={() => setShowPromoPopup(false)}
                aria-label="Tutup promo"
                className="absolute top-3 right-3 z-10 w-8 h-8 rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center transition"
              >
                <X className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowPromoPopup(false);
                  setAuthMode('register');
                  setAuthError('');
                  setShowAuthModal(true);
                }}
                className="block w-full focus:outline-none"
              >
                <img
                  src="/promo-banner.png"
                  alt="Promo Member Baru Diskon 20% Dapoer Katendjo"
                  className="w-full h-auto object-cover block"
                />
              </button>
              <div className="p-3 bg-[#053e2f] flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowPromoPopup(false);
                    setAuthMode('register');
                    setAuthError('');
                    setShowAuthModal(true);
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-stone-950 font-bold text-xs transition"
                >
                  Klaim Diskon 20%
                </button>
                <button
                  type="button"
                  onClick={() => setShowPromoPopup(false)}
                  className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal Login / Daftar Akun Pelanggan & Poin Loyalitas */}
        {showAuthModal && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-[2px] z-50 flex items-center justify-center p-4">
            <div className="bg-white w-full max-w-sm rounded-3xl overflow-hidden shadow-2xl border border-stone-200">
              <div className="px-5 py-4 bg-gradient-to-r from-emerald-900 to-stone-900 text-white flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-white/15 flex items-center justify-center">
                    <Award className="w-4 h-4 text-emerald-300" />
                  </div>
                  <div>
                    <h3 className="font-bold text-sm leading-tight">
                      {loggedInCustomer ? 'Profil Member' : 'Member Dapoer Katendjo'}
                    </h3>
                    <p className="text-[11px] text-emerald-200/90">
                      {loggedInCustomer
                        ? 'Kelola poin & voucher loyalitas Anda'
                        : 'Kumpulkan poin & nikmati promo spesial'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAuthModal(false)}
                  className="p-1.5 rounded-full text-white/70 hover:text-white hover:bg-white/10 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {loggedInCustomer ? (
                <div className="p-5 space-y-4 text-xs">
                  <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-900 to-stone-900 text-white space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase tracking-wider text-emerald-300 font-bold">
                        {loggedInCustomer.segment}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500 text-stone-950 font-bold text-[10px]">
                        Member Aktif
                      </span>
                    </div>
                    <div className="text-base font-extrabold">{loggedInCustomer.name}</div>
                    <div className="text-[11px] text-emerald-100/80">{loggedInCustomer.phoneMasked}</div>
                    <div className="pt-2 border-t border-white/15 flex items-center justify-between">
                      <span>Poin Loyalitas Anda</span>
                      <span className="text-lg font-extrabold text-emerald-300 tabular-nums">
                        {loggedInCustomer.loyaltyPoints} Poin
                      </span>
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-stone-500">Nilai Tukar Diskon</span>
                      <span className="font-bold text-emerald-800">
                        {formatRupiah(loggedInCustomer.loyaltyPoints * 100)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-stone-500">Voucher Pengguna Baru 20%</span>
                      <span
                        className={`font-bold ${
                          loggedInCustomer.welcomeDiscountUsed ? 'text-stone-400' : 'text-emerald-700'
                        }`}
                      >
                        {loggedInCustomer.welcomeDiscountUsed ? 'Sudah Digunakan' : 'Tersedia!'}
                      </span>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        logoutCustomer();
                        setLoggedInCustomerId(null);
                        setPointsToRedeem(0);
                      }}
                      className="flex-1 py-2.5 rounded-xl border border-stone-300 text-stone-700 font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-stone-50 transition"
                    >
                      <LogOut className="w-3.5 h-3.5" /> Keluar
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAuthModal(false)}
                      className="flex-1 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold transition"
                    >
                      Pesan Sekarang
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-5 space-y-4 text-xs">
                  <div className="grid grid-cols-2 gap-1 bg-stone-100 p-1 rounded-xl">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('login');
                        setAuthError('');
                      }}
                      className={`py-2 rounded-lg font-bold transition ${
                        authMode === 'login'
                          ? 'bg-white text-emerald-900 shadow-xs'
                          : 'text-stone-500 hover:text-stone-800'
                      }`}
                    >
                      Masuk Akun
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('register');
                        setAuthError('');
                      }}
                      className={`py-2 rounded-lg font-bold transition ${
                        authMode === 'register'
                          ? 'bg-white text-emerald-900 shadow-xs'
                          : 'text-stone-500 hover:text-stone-800'
                      }`}
                    >
                      Daftar Baru (20%)
                    </button>
                  </div>

                  {authMode === 'register' ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        setAuthError('');
                        if (!authName.trim() || !onRegisterCustomer) return;
                        const result = onRegisterCustomer({
                          name: authName.trim(),
                          phone: authPhone.trim(),
                          segment: authSegment,
                          pin: authPin.trim(),
                        });
                        if (!result.ok) {
                          setAuthError(result.error);
                          return;
                        }
                        setLoggedInCustomerId(result.customer.id);
                        setCustomerName(result.customer.name);
                        setUseWelcomeDiscount(true);
                        setPromoCode('NONE');
                        setShowAuthModal(false);
                        setAuthName('');
                        setAuthPhone('');
                      }}
                      className="space-y-3"
                    >
                      <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-[11px] leading-relaxed">
                        Daftar 1x per nomor WhatsApp untuk mendapatkan{' '}
                        <strong>Diskon 20%</strong> + <strong>50 Poin</strong> sambutan.
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[11px] font-semibold text-stone-600">
                          Nama Lengkap
                        </label>
                        <input
                          type="text"
                          required
                          value={authName}
                          onChange={(e) => setAuthName(e.target.value)}
                          placeholder="Contoh: Budi Santoso"
                          className="w-full px-3.5 py-2.5 border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[11px] font-semibold text-stone-600">
                          No. WhatsApp
                        </label>
                        <input
                          type="tel"
                          required
                          value={authPhone}
                          onChange={(e) => setAuthPhone(e.target.value)}
                          placeholder="081234567890"
                          className="w-full px-3.5 py-2.5 border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                        />
                      </div>
                      {authError && (
                        <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-[11px] font-medium">
                          {authError}
                        </div>
                      )}
                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="space-y-1">
                          <label className="block text-[11px] font-semibold text-stone-600">
                            Kategori
                          </label>
                          <select
                            value={authSegment}
                            onChange={(e) => setAuthSegment(e.target.value as Customer['segment'])}
                            className="w-full px-3 py-2.5 border border-stone-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                          >
                            <option value="Pelajar/Mahasiswa">Pelajar / Mahasiswa</option>
                            <option value="Komunitas">Komunitas</option>
                            <option value="Umum">Umum</option>
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="block text-[11px] font-semibold text-stone-600">
                            PIN Keamanan
                          </label>
                          <input
                            type="password"
                            inputMode="numeric"
                            maxLength={6}
                            value={authPin}
                            onChange={(e) => setAuthPin(e.target.value)}
                            placeholder="4 digit PIN"
                            className="w-full px-3.5 py-2.5 border border-stone-300 rounded-xl font-mono focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                          />
                        </div>
                      </div>
                      <button
                        type="submit"
                        className="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold shadow-sm transition"
                      >
                        Daftar &amp; Klaim Diskon 20%
                      </button>
                    </form>
                  ) : (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        setAuthError('');
                        // PIN dicocokkan di server; browser tidak pernah menerima PIN pelanggan.
                        try {
                          const found = await loginCustomer(authName.trim(), authPin.trim());
                          setLoggedInCustomerId(found.id);
                          setCustomerName(found.name);
                          setShowAuthModal(false);
                        } catch (err) {
                          setAuthError(extractApiError(err, 'Akun tidak ditemukan atau PIN salah.'));
                        }
                      }}
                      className="space-y-3"
                    >
                      <div className="space-y-1">
                        <label className="block text-[11px] font-semibold text-stone-600">
                          Nama atau Username
                        </label>
                        <input
                          type="text"
                          required
                          value={authName}
                          onChange={(e) => setAuthName(e.target.value)}
                          placeholder="Masukkan nama atau username"
                          className="w-full px-3.5 py-2.5 border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[11px] font-semibold text-stone-600">
                          PIN Akun
                        </label>
                        <input
                          type="password"
                          inputMode="numeric"
                          maxLength={6}
                          value={authPin}
                          onChange={(e) => setAuthPin(e.target.value)}
                          placeholder="Masukkan PIN Anda"
                          className="w-full px-3.5 py-2.5 border border-stone-300 rounded-xl font-mono focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                        />
                      </div>
                      {authError && (
                        <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-[11px] font-medium">
                          {authError}
                        </div>
                      )}
                      <button
                        type="submit"
                        className="w-full py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white font-bold inline-flex items-center justify-center gap-1.5 shadow-sm transition"
                      >
                        <LogIn className="w-3.5 h-3.5" /> Masuk Akun
                      </button>
                    </form>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
