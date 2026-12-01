import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Coffee,
  MapPin,
  MessageCircle,
  Minus,
  Plus,
  Search,
  Settings,
  ShoppingBag,
  Tag,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { formatRupiah } from '../lib/accounting';
import type { AppState, MenuItem } from '../types';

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
  }) => string | null;
  selectedTablePreset?: string;
  onOpenAdmin?: () => void;
}

export function MobileCustomerApp({
  state,
  onSubmitOrder,
  selectedTablePreset,
  onOpenAdmin,
}: MobileCustomerAppProps) {
  const [activeTab, setActiveTab] = useState<'menu' | 'orders'>('menu');
  const [category, setCategory] = useState<'Semua' | MenuItem['category']>('Semua');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [customerName, setCustomerName] = useState('');
  const [tableLoc, setTableLoc] = useState(selectedTablePreset || 'Meja Lt. 2 (Area Nugas)');
  const [paymentMethod, setPaymentMethod] = useState('QRIS (Di Kasir)');
  const [promoCode, setPromoCode] = useState('NONE');
  const [notes, setNotes] = useState('');
  const [privacyConsent, setPrivacyConsent] = useState(true);

  React.useEffect(() => {
    if (selectedTablePreset) setTableLoc(selectedTablePreset);
  }, [selectedTablePreset]);

  const activePromos = useMemo(() => state.promos.filter((p) => p.active), [state.promos]);

  const filteredMenus = useMemo(() => {
    return state.menus.filter((item) => {
      const matchCat = category === 'Semua' || item.category === category;
      const q = search.toLowerCase();
      const matchSearch =
        item.name.toLowerCase().includes(q) || item.desc.toLowerCase().includes(q);
      return matchCat && matchSearch;
    });
  }, [state.menus, category, search]);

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

    const promo = activePromos.find((p) => p.code === promoCode && subtotal >= p.minSpend);
    let discount = 0;
    if (promo && subtotal > 0) {
      discount =
        promo.type === 'PERCENT' ? Math.round((subtotal * promo.value) / 100) : promo.value;
      discount = Math.min(subtotal, discount);
    }
    const finalTotal = Math.max(0, subtotal - discount);

    return { totalItems, subtotal, discount, finalTotal, detailedItems };
  }, [cart, state.menus, activePromos, promoCode]);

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
    const orderId = onSubmitOrder({
      cart,
      customerName: customerName.trim() || 'Pelanggan Meja',
      table: tableLoc,
      payment: paymentMethod,
      promoCode,
      notes,
      channel: 'Mobile Self-Order',
      actorName: customerName.trim() || 'Pelanggan Mobile',
      actorRole: 'PEMILIK',
      privacyConsent,
    });
    if (orderId) {
      setCart({});
      setNotes('');
      setDrawerOpen(false);
      setActiveTab('orders');
    }
  };

  return (
    <div className="min-h-screen w-full bg-stone-100 flex flex-col">
      <div className="w-full max-w-lg mx-auto flex-1 flex flex-col bg-stone-50 min-h-screen shadow-sm">
        {/* Clean Brand Header */}
        <header className="bg-gradient-to-br from-stone-900 via-amber-950 to-amber-900 text-white px-4 pt-4 pb-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src="/logo-katendjo.jpg"
                alt="Logo Dapoer Katendjo"
                className="w-10 h-10 rounded-xl object-cover border border-amber-400/50 shrink-0 shadow-sm"
              />
              <div className="min-w-0">
                <h1 className="font-bold text-base leading-tight truncate">
                  {state.settings.name}
                </h1>
                <p className="text-[11px] text-amber-200/90 flex items-center gap-1 truncate mt-0.5">
                  <MapPin className="w-3 h-3 shrink-0" />
                  <span className="truncate">{tableLoc}</span>
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('orders')}
                className="bg-white/10 hover:bg-white/20 px-2.5 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 transition"
              >
                <Clock className="w-3.5 h-3.5 text-amber-300" />
                <span>Pesanan</span>
                {state.orders.length > 0 && (
                  <span className="bg-amber-500 text-stone-950 font-bold text-[10px] px-1.5 rounded-full">
                    {state.orders.length}
                  </span>
                )}
              </button>
              {onOpenAdmin && (
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  title="Panel Staf"
                  className="bg-white/10 hover:bg-white/20 p-2 rounded-xl transition"
                >
                  <Settings className="w-3.5 h-3.5 text-stone-200" />
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Tabs */}
        <nav className="grid grid-cols-2 bg-white border-b border-stone-200 text-xs font-semibold sticky top-0 z-20">
          <button
            type="button"
            onClick={() => setActiveTab('menu')}
            className={`py-3 flex items-center justify-center gap-1.5 border-b-2 transition ${
              activeTab === 'menu'
                ? 'border-amber-700 text-amber-800 bg-amber-50/40'
                : 'border-transparent text-stone-500 hover:text-stone-800'
            }`}
          >
            <UtensilsCrossed className="w-3.5 h-3.5" />
            <span>Menu</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('orders')}
            className={`py-3 flex items-center justify-center gap-1.5 border-b-2 transition ${
              activeTab === 'orders'
                ? 'border-amber-700 text-amber-800 bg-amber-50/40'
                : 'border-transparent text-stone-500 hover:text-stone-800'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Status Pesanan</span>
          </button>
        </nav>

        {/* Catalog View */}
        {activeTab === 'menu' ? (
          <main className="flex-1 p-4 space-y-4 pb-24">
            {/* Highlight Promo Card */}
            {activePromos.length > 0 && (
              <div className="bg-gradient-to-r from-amber-800 to-amber-700 rounded-2xl p-3.5 text-white shadow-xs">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider bg-white/15 px-2 py-0.5 rounded-full">
                      <Tag className="w-3 h-3" /> Promo Pelajar & Mahasiswa
                    </span>
                    <h2 className="font-bold text-sm leading-snug">{activePromos[0].title}</h2>
                    <p className="text-[11px] text-amber-100/90">{activePromos[0].subtitle}</p>
                  </div>
                </div>
                <div className="mt-2.5 pt-2 border-t border-white/15 flex items-center justify-between text-[11px]">
                  <span>
                    Kode:{' '}
                    <strong className="bg-white text-amber-900 px-1.5 py-0.5 rounded font-bold">
                      {activePromos[0].code}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setPromoCode(activePromos[0].code);
                      setDrawerOpen(true);
                    }}
                    className="font-semibold text-amber-100 hover:text-white underline"
                  >
                    Terapkan →
                  </button>
                </div>
              </div>
            )}

            {/* Search & Categories */}
            <div className="space-y-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-stone-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari kopi, milk base, jus, mocktail, dessert..."
                  className="w-full pl-9 pr-3 py-2 bg-white border border-stone-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-amber-600"
                />
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {(
                  [
                    'Semua',
                    'Coffee',
                    'Milk Base',
                    'Juice',
                    'Mocktail',
                    'Tea',
                    'Dessert',
                    'Makanan',
                  ] as const
                ).map((cat) => {
                  const count =
                    cat === 'Semua'
                      ? state.menus.length
                      : state.menus.filter((m) => m.category === cat).length;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`px-3 py-1.5 rounded-full text-xs whitespace-nowrap transition inline-flex items-center gap-1 ${
                        category === cat
                          ? 'font-semibold bg-stone-900 text-white'
                          : 'font-medium bg-white border border-stone-200 text-stone-600 hover:bg-stone-100'
                      }`}
                    >
                      <span>{cat}</span>
                      <span
                        className={`text-[10px] ${
                          category === cat ? 'text-amber-300' : 'text-stone-400'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Menu Grid */}
            <div className="flex items-center justify-between text-[11px] text-stone-500 px-0.5">
              <span>
                Menampilkan <strong className="text-stone-800">{filteredMenus.length}</strong> menu
                {category !== 'Semua' ? ` · ${category}` : ''}
              </span>
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="text-amber-700 font-semibold hover:underline"
                >
                  Reset pencarian
                </button>
              )}
            </div>

            {filteredMenus.length === 0 ? (
              <div className="bg-white rounded-2xl border border-stone-200 p-8 text-center text-xs text-stone-500">
                Tidak ada menu yang cocok dengan kata kunci &ldquo;{search}&rdquo;.
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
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
                      className={`bg-white rounded-2xl border border-stone-200/90 overflow-hidden flex flex-col justify-between transition ${
                        !item.available ? 'opacity-55' : 'hover:border-amber-300'
                      }`}
                    >
                      <div>
                        <div className="relative h-32 bg-stone-100 overflow-hidden">
                          <img src={item.image} alt={item.name} className="w-full h-full object-cover" />
                          {item.badge && (
                            <span className="absolute top-2 left-2 bg-stone-900/80 backdrop-blur-xs text-amber-200 text-[10px] font-semibold px-2 py-0.5 rounded-full">
                              {item.badge}
                            </span>
                          )}
                          <span className="absolute bottom-2 right-2 bg-white/90 text-stone-700 text-[9px] font-semibold px-1.5 py-0.5 rounded-md border border-stone-200/70">
                            {item.stockMode === 'ETALASE_BATCH'
                              ? etalaseAvail > 0
                                ? `Etalase · ${etalaseAvail} porsi`
                                : `${item.category} · Masak`
                              : item.category}
                          </span>
                          {!item.available && (
                            <span className="absolute inset-0 bg-stone-900/65 text-white font-semibold text-xs flex items-center justify-center">
                              Habis
                            </span>
                          )}
                        </div>
                        <div className="p-3">
                          <h3 className="font-bold text-xs text-stone-900 leading-snug line-clamp-1">
                            {item.name}
                          </h3>
                          <p className="text-[11px] text-stone-500 mt-1 line-clamp-2 leading-relaxed">
                            {item.desc}
                          </p>
                        </div>
                      </div>
                      <div className="px-3 pb-3 pt-1 flex items-center justify-between">
                        <span className="font-bold text-xs text-amber-800 tabular-nums">
                          {formatRupiah(item.price)}
                        </span>
                        {item.available ? (
                          qty === 0 ? (
                            <button
                              type="button"
                              onClick={() => addItem(item.id)}
                              className="w-7 h-7 rounded-xl bg-amber-700 hover:bg-amber-800 text-white flex items-center justify-center transition"
                            >
                              <Plus className="w-4 h-4" />
                            </button>
                          ) : (
                            <div className="flex items-center gap-1.5 bg-amber-50 border border-amber-300 rounded-xl px-1.5 py-0.5">
                              <button
                                type="button"
                                onClick={() => decItem(item.id)}
                                className="w-5 h-5 rounded-lg bg-white text-amber-900 flex items-center justify-center"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="text-xs font-bold text-amber-900 tabular-nums">{qty}</span>
                              <button
                                type="button"
                                onClick={() => addItem(item.id)}
                                className="w-5 h-5 rounded-lg bg-amber-700 text-white flex items-center justify-center"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          )
                        ) : (
                          <span className="text-[10px] text-red-600 font-semibold">Habis</span>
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
          <main className="flex-1 p-4 space-y-3 pb-24">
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

            <div className="space-y-2.5">
              {state.orders.map((order) => {
                const badgeStyle =
                  order.status === 'Selesai'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : order.status === 'Diproses'
                    ? 'bg-blue-50 text-blue-700 border-blue-200'
                    : 'bg-amber-50 text-amber-700 border-amber-200';
                return (
                  <div
                    key={order.id}
                    className="bg-white p-3.5 rounded-2xl border border-stone-200 space-y-2"
                  >
                    <div className="flex items-center justify-between border-b border-stone-100 pb-2">
                      <div>
                        <span className="font-bold text-xs text-stone-900">#{order.id}</span>
                        <span className="text-[11px] text-stone-400 ml-2">{order.time}</span>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border inline-flex items-center gap-1 ${badgeStyle}`}
                      >
                        <CheckCircle2 className="w-3 h-3" />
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
                      <span className="font-bold text-sm text-amber-800 tabular-nums">
                        {formatRupiah(order.total)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </main>
        )}

        {/* Fixed Cart CTA */}
        <div className="fixed bottom-0 left-0 right-0 z-30">
          <div className="max-w-lg mx-auto p-3 bg-white/95 backdrop-blur-xs border-t border-stone-200">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="w-full py-3 px-4 rounded-2xl bg-amber-700 hover:bg-amber-800 text-white font-semibold text-xs sm:text-sm flex items-center justify-between shadow-sm transition"
            >
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-4 h-4" />
                <span>Keranjang ({cartSummary.totalItems})</span>
              </div>
              <span className="font-bold tabular-nums">{formatRupiah(cartSummary.finalTotal)}</span>
            </button>
          </div>
        </div>

        {/* Checkout Sheet */}
        {drawerOpen && (
          <div className="fixed inset-0 bg-black/50 z-40 flex flex-col justify-end">
            <div className="bg-white rounded-t-3xl max-w-lg w-full mx-auto max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
              <div className="px-4 py-3.5 border-b border-stone-200 flex items-center justify-between bg-stone-50">
                <h3 className="font-bold text-sm text-stone-900 flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4 text-amber-700" />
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

              <div className="p-4 overflow-y-auto space-y-3.5 flex-1 text-xs">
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
                              className="w-7 h-7 rounded-lg bg-amber-700 text-white flex items-center justify-center"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="pt-2 border-t border-stone-200 space-y-2.5">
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
                        <option value="Meja Lt. 1 (Indoor)">Meja Lt. 1 (Indoor)</option>
                        <option value="Meja Lt. 2 (Area Nugas)">Meja Lt. 2 (Area Nugas)</option>
                        <option value="Area Semi-Outdoor">Area Semi-Outdoor</option>
                        <option value="Takeaway / Bungkus">Takeaway / Bungkus</option>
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
                      value={promoCode}
                      onChange={(e) => setPromoCode(e.target.value)}
                      className="w-full px-2.5 py-2 border border-amber-300 bg-amber-50/50 rounded-xl text-xs font-medium text-amber-900"
                    >
                      <option value="NONE">Tidak Pakai Promo</option>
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
                  <div className="flex justify-between text-emerald-700 font-medium">
                    <span>Diskon Promo</span>
                    <span>- {formatRupiah(cartSummary.discount)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-sm text-stone-900 pt-1.5 border-t border-stone-200">
                    <span>Total Pembayaran</span>
                    <span>{formatRupiah(cartSummary.finalTotal)}</span>
                  </div>
                </div>
              </div>

              <div className="p-3.5 bg-white border-t border-stone-200">
                <button
                  type="button"
                  onClick={handleCheckout}
                  className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm transition"
                >
                  Kirim Pesanan
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
