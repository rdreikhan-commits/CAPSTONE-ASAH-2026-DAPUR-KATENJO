import { useCallback, useEffect, useRef, useState } from 'react';
import { createInitialState } from '../data/seed';
import { DEFAULT_TABLES } from '../lib/tables';
import { nextSequentialId } from '../lib/ids';
import {
  hasDuplicatePhone,
  isAnonymousCustomerName,
  isValidCustomerPin,
  normalizePhone,
  uniqueUsername,
} from '../lib/customerRules';
import {
  extractApiError,
  StateConflictError,
  fetchAppState,
  getAuthToken,
  getCustomerToken,
  newOrderRef,
  STATE_REFRESH_EVENT,
  resetAppState,
  saveAppState,
  setStaffPin,
} from '../lib/apiClient';
import {
  checkRecipeCapacity,
  computeMenuGramAndHPP,
  formatGram,
  formatRupiah,
  getRemainingGram,
} from '../lib/accounting';
import type {
  AppState,
  AssetCategory,
  AttendanceRecord,
  CashFlowCategory,
  Customer,
  DepreciationMethod,
  DiningTable,
  Employee,
  ReservationBooking,
  MenuItem,
  OrderStatus,
  PromoVoucher,
  UserRole,
} from '../types';
import type { ToastType } from '../components/ui/Toast';

const LOCAL_STORAGE_KEY = 'dapoer_katendjo_state_v1';

export function useKatendjoStore() {
  const [state, setState] = useState<AppState>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (saved) {
        const cached = JSON.parse(saved) as AppState;
        // Salinan versi publik (pesanan/jurnal hanya nomor) tidak cocok untuk halaman staf:
        // bila sesi staf masih ada, tunggu data lengkap dari server.
        const publicCopy =
          (cached.orders || []).some((o) => !Array.isArray(o.items)) ||
          (cached.ledger || []).some((l) => typeof l.amount !== 'number');
        if (!(publicCopy && getAuthToken())) return cached;
      }
    } catch {
      // ignore
    }
    return createInitialState();
  });

  const [apiConnected, setApiConnected] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: ToastType } | null>(null);
  const toastTimer = useRef<number | null>(null);
  const isHydrated = useRef(false);
  const isWriting = useRef(false);
  const stateRef = useRef(state);
  stateRef.current = state;

  const showToast = useCallback((msg: string, type: ToastType = 'success') => {
    setToast({ msg, type });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3600);
  }, []);

  // Load initial state & keep Admin <-> Customer tabs synchronized via Axios /api/v1/state
  useEffect(() => {
    let active = true;
    const pullFromServer = async () => {
      if (isWriting.current) return;
      // Isi data bergantung pada siapa yang meminta (publik, pelanggan, staf). Hasil permintaan yang
      // dikirim sebelum login/keluar dibuang supaya tidak menimpa data milik sesi yang baru.
      const identity = `${getAuthToken()}|${getCustomerToken()}`;
      try {
        const serverState = await fetchAppState();
        if (identity !== `${getAuthToken()}|${getCustomerToken()}`) return;
        if (active && !isWriting.current && serverState && Array.isArray(serverState.menus)) {
          stateRef.current = serverState;
          setState(serverState);
          setApiConnected(true);
          localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(serverState));
        }
      } catch {
        if (active) setApiConnected(false);
      } finally {
        isHydrated.current = true;
      }
    };

    void pullFromServer();
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void pullFromServer();
      }
    }, 4000);
    const onFocus = () => void pullFromServer();
    window.addEventListener('focus', onFocus);
    window.addEventListener(STATE_REFRESH_EVENT, onFocus);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener(STATE_REFRESH_EVENT, onFocus);
    };
  }, []);

  // Perubahan yang belum dikonfirmasi server. Bila server menolak (409) karena perangkat lain
  // sudah mengubah data, perubahan ini dijalankan ulang di atas data terbaru dari server.
  const pendingOps = useRef<Array<(prev: AppState) => AppState>>([]);
  const flushing = useRef(false);

  const flushPending = useCallback(async () => {
    if (flushing.current) return;
    flushing.current = true;
    isWriting.current = true;
    setSyncing(true);
    let conflicts = 0;
    try {
      while (pendingOps.current.length > 0) {
        const sentCount = pendingOps.current.length;
        const snapshot = stateRef.current;
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(snapshot));
        try {
          await saveAppState(snapshot);
          pendingOps.current.splice(0, sentCount);
          setApiConnected(true);
          conflicts = 0;
        } catch (err) {
          if (err instanceof StateConflictError) {
            conflicts += 1;
            if (conflicts > 3) {
              pendingOps.current = [];
              stateRef.current = err.serverState;
              setState(err.serverState);
              localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(err.serverState));
              showToast('Data terus berubah dari perangkat lain. Perubahan terakhir belum tersimpan, silakan ulangi.', 'error');
              break;
            }
            let rebased = err.serverState;
            for (const op of pendingOps.current) rebased = op(rebased);
            stateRef.current = rebased;
            setState(rebased);
            continue;
          }
          pendingOps.current = [];
          setApiConnected(false);
          showToast(extractApiError(err, 'Gagal menyimpan perubahan ke server.'), 'error');
          break;
        }
      }
    } finally {
      flushing.current = false;
      isWriting.current = false;
      setSyncing(false);
    }
  }, [showToast]);

  const commit = useCallback(
    (updater: (prev: AppState) => AppState) => {
      // Dihitung sinkron dari stateRef (bukan lewat updater setState) agar efek samping
      // di dalam `updater` (mis. ID order yang dihasilkan) selalu bisa langsung dibaca
      // oleh pemanggil, tidak tergantung kapan React memutuskan menjalankan updater-nya.
      const next = updater(stateRef.current);
      if (next === stateRef.current) return;
      stateRef.current = next;
      setState(next);
      if (isHydrated.current) {
        pendingOps.current.push(updater);
        void flushPending();
      } else {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
      }
    },
    [flushPending]
  );

  // Tunggu sampai semua perubahan lokal selesai dikirim ke server (berhasil atau gagal), maks. ~30 detik.
  const waitForSync = useCallback(async () => {
    for (let i = 0; i < 100; i += 1) {
      if (!flushing.current && pendingOps.current.length === 0) return;
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
  }, []);

  // Muat ulang dari server sekarang juga (mis. tepat setelah staf login: data publik yang sedang
  // dipegang browser belum memuat laporan, pesanan, dan jurnal lengkap).
  const reloadFromServer = useCallback(async () => {
    if (isWriting.current) return;
    try {
      const serverState = await fetchAppState();
      if (!isWriting.current && serverState && Array.isArray(serverState.menus)) {
        stateRef.current = serverState;
        setState(serverState);
        setApiConnected(true);
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(serverState));
      }
    } catch {
      setApiConnected(false);
    }
  }, []);

  const submitOrder = useCallback(
    (params: {
      cart: Record<string, number>;
      customerName: string;
      table: string;
      payment: string;
      promoCode: string;
      notes: string;
      channel: 'Mobile Self-Order' | 'POS Walk-in';
      actorName: string;
      actorRole: UserRole | 'PELANGGAN';
      paymentStatus?: 'PAID' | 'UNPAID';
      privacyConsent?: boolean;
      customerId?: string;
      pointsToRedeem?: number;
      useWelcomeDiscount?: boolean;
      customItems?: Array<{ id: string; name: string; price: number; qty: number }>;
    }) => {
      const itemsList = Object.entries(params.cart).filter(([, qty]) => qty > 0);
      const customList = (params.customItems || []).filter((c) => c.qty > 0 && c.name.trim());
      if (itemsList.length === 0 && customList.length === 0) {
        showToast('Pilih minimal 1 menu terlebih dahulu!', 'warning');
        return null;
      }

      let createdOrderId = '';
      let totalGramsUsed = 0;
      let orderShortageMsg = '';

      commit((prev) => {
        let subtotal = 0;
        let totalGrams = 0;
        const orderItems: Array<{ menuId: string; name: string; qty: number; price: number }> = [];
        const gramByIng: Record<string, number> = {};

        const updatedMenus = prev.menus.map((m) => ({ ...m }));
        const updatedIngredients = prev.ingredients.map((i) => ({ ...i }));
        const updatedEtalase = (prev.etalase || []).map((e) => ({ ...e }));
        const etalaseDetailsText: string[] = [];

        for (const [menuId, qty] of itemsList) {
          const menu = updatedMenus.find((m) => m.id === menuId);
          if (!menu || !menu.available) continue;
          const { hpp, totalGram, breakdown } = computeMenuGramAndHPP(menu, updatedIngredients);
          subtotal += menu.price * qty;
          menu.soldCount += qty;
          orderItems.push({ menuId: menu.id, name: menu.name, qty, price: menu.price });

          if (menu.stockMode === 'ETALASE_BATCH') {
            let et = updatedEtalase.find((e) => e.menuId === menu.id);
            if (!et) {
              et = {
                menuId: menu.id,
                menuName: menu.name,
                category: menu.category,
                cookedQty: 0,
                soldQty: 0,
                wasteQty: 0,
                unitCostHPP: Math.round(hpp),
                totalCookedCost: 0,
                totalSoldCost: 0,
                totalWasteCost: 0,
                lastCookedAt: 'Hari ini, Baru saja',
              };
              updatedEtalase.push(et);
            }
            const availEtalase = Math.max(0, et.cookedQty - et.soldQty - et.wasteQty);
            const fromEtalase = Math.min(availEtalase, qty);
            const shortfall = qty - fromEtalase;

            if (fromEtalase > 0) {
              const remVal = Math.max(0, et.totalCookedCost - et.totalSoldCost - et.totalWasteCost);
              const soldCost =
                fromEtalase === availEtalase ? remVal : (remVal / availEtalase) * fromEtalase;
              et.soldQty += fromEtalase;
              et.totalSoldCost += soldCost;
              etalaseDetailsText.push(`${menu.name} ${fromEtalase} porsi (Etalase)`);
            }
            if (shortfall > 0) {
              const directCost = hpp * shortfall;
              et.cookedQty += shortfall;
              et.soldQty += shortfall;
              et.totalCookedCost += directCost;
              et.totalSoldCost += directCost;
              totalGrams += totalGram * shortfall;
              for (const b of breakdown) {
                gramByIng[b.ingId] = (gramByIng[b.ingId] || 0) + b.gram * shortfall;
              }
              etalaseDetailsText.push(`${menu.name} ${shortfall} porsi (Masak Langsung)`);
            }
          } else {
            totalGrams += totalGram * qty;
            for (const b of breakdown) {
              gramByIng[b.ingId] = (gramByIng[b.ingId] || 0) + b.gram * qty;
            }
          }
        }

        for (const c of customList) {
          subtotal += c.price * c.qty;
          orderItems.push({ menuId: c.id, name: c.name.trim(), qty: c.qty, price: c.price });
        }

        const cleanCustomerName = params.customerName.trim() || 'Pelanggan Dapoer Katendjo';
        // Self-order wajib lewat akun (customerId); nama saja tidak boleh memakai poin/akun orang lain.
        // Nama umum (tamu) tidak pernah dipetakan ke akun pelanggan.
        const anonymousGuest = !params.customerId && isAnonymousCustomerName(cleanCustomerName);
        const existingCust = prev.customers.find(
          (c) =>
            (params.customerId && c.id === params.customerId) ||
            (!params.customerId &&
              params.channel !== 'Mobile Self-Order' &&
              !anonymousGuest &&
              c.name.toLowerCase() === cleanCustomerName.toLowerCase())
        );

        const canUseWelcome =
          Boolean(params.useWelcomeDiscount) &&
          Boolean(existingCust && !existingCust.welcomeDiscountUsed) &&
          subtotal > 0;
        const welcomeDiscount = canUseWelcome ? Math.round(subtotal * 0.2) : 0;

        // Diskon pengguna baru tidak dapat digabung dengan voucher promo (mis. MAHASISWA20)
        const promo = !canUseWelcome
          ? prev.promos.find(
              (p) => p.code === params.promoCode && p.active && subtotal >= p.minSpend
            )
          : undefined;
        let promoDiscount = 0;
        if (promo && subtotal > 0) {
          promoDiscount =
            promo.type === 'PERCENT'
              ? Math.round((subtotal * promo.value) / 100)
              : promo.value;
          promoDiscount = Math.min(subtotal, promoDiscount);
        }

        const maxRedeemablePts = existingCust ? existingCust.loyaltyPoints : 0;
        const requestedPts = Math.max(0, Math.min(maxRedeemablePts, params.pointsToRedeem || 0));
        const remainingBeforePts = Math.max(0, subtotal - promoDiscount - welcomeDiscount);
        const pointsRedeemed = Math.min(requestedPts, Math.ceil(remainingBeforePts / 100));
        const pointsDiscount = Math.min(remainingBeforePts, pointsRedeemed * 100);

        const discount = Math.min(subtotal, promoDiscount + welcomeDiscount + pointsDiscount);
        const finalTotal = Math.max(0, subtotal - discount);

        const usedDetailsText: string[] = [];
        const shortIngs: string[] = [];
        for (const [ingId, g] of Object.entries(gramByIng)) {
          const target = updatedIngredients.find((i) => i.id === ingId);
          if (target) {
            const avail = getRemainingGram(target);
            if (g > avail + 1e-6) {
              shortIngs.push(
                `${target.name} (butuh ${Math.round(g)}${target.unit}, sisa ${Math.round(avail)}${target.unit})`
              );
            }
          }
        }
        if (shortIngs.length > 0) {
          orderShortageMsg = `Stok bahan tidak cukup untuk pesanan ini: ${shortIngs.slice(0, 3).join(', ')}. Silakan restock dulu.`;
          return prev;
        }
        for (const [ingId, g] of Object.entries(gramByIng)) {
          const target = updatedIngredients.find((i) => i.id === ingId);
          if (target) {
            target.usedGram = Number((target.usedGram + g).toFixed(2));
            usedDetailsText.push(`${target.name} ${g}${target.unit}`);
          }
        }

        const orderId = nextSequentialId(prev.orders, 'ORD', 105);
        // Pesanan dari HP pelanggan diberi kode acak agar hanya browser pemesan yang melihat detailnya.
        const clientRef = params.channel === 'Mobile Self-Order' ? newOrderRef() : undefined;
        createdOrderId = orderId;
        totalGramsUsed = totalGrams;

        const nowLabel = 'Hari ini, Baru saja';
        const nowIso = new Date().toISOString();

        const isUnpaid = params.paymentStatus === 'UNPAID';
        const updatedPromos = isUnpaid
          ? prev.promos
          : prev.promos.map((p) =>
              promo && p.code === promo.code
                ? {
                    ...p,
                    usageCount: p.usageCount + 1,
                    totalDiscountGiven: p.totalDiscountGiven + promoDiscount,
                  }
                : p
            );

        // Customer loyalty update (respect privacy flag: don't store sensitive details)
        const earnedPoints = Math.floor(finalTotal / 1000);
        const updatedCustomers = isUnpaid
          ? prev.customers
          : existingCust
          ? prev.customers.map((c) =>
              c.id === existingCust.id
                ? {
                    ...c,
                    visits: c.visits + 1,
                    totalSpent: c.totalSpent + finalTotal,
                    loyaltyPoints: Math.max(0, c.loyaltyPoints - pointsRedeemed) + earnedPoints,
                    welcomeDiscountUsed: c.welcomeDiscountUsed || canUseWelcome,
                    lastVisit: nowLabel,
                  }
                : c
            )
          : params.privacyConsent !== false && !anonymousGuest
          ? [
              {
                id: `cust_${prev.customers.length + 1}`,
                name: cleanCustomerName,
                segment: promo?.code === 'MAHASISWA20' ? ('Pelajar/Mahasiswa' as const) : ('Umum' as const),
                phoneMasked: 'Privasi Terlindungi',
                visits: 1,
                totalSpent: finalTotal,
                loyaltyPoints: earnedPoints,
                privacyConsent: true,
                lastVisit: nowLabel,
              },
              ...prev.customers,
            ]
          : prev.customers;

        const newOrder = {
          id: orderId,
          time: nowLabel,
          createdAt: nowIso,
          period: 'today' as const,
          channel: params.channel,
          customer: cleanCustomerName,
          table: params.table,
          items: orderItems,
          subtotal,
          discount: isUnpaid ? 0 : discount,
          total: isUnpaid ? subtotal : finalTotal,
          promoCode: !isUnpaid && promo ? promo.code : 'NONE',
          payment: isUnpaid ? 'Open Bill (Belum Lunas)' : params.payment,
          paymentStatus: (isUnpaid ? 'UNPAID' : 'PAID') as 'PAID' | 'UNPAID',
          status: (isUnpaid ? 'Baru' : params.channel === 'POS Walk-in' ? 'Diproses' : 'Baru') as OrderStatus,
          notes: params.notes.trim(),
          ...(clientRef ? { clientRef } : {}),
          // Pesanan dari akun pelanggan dicatat dengan ID akunnya: server memakai ini (bukan nama)
          // untuk menentukan siapa yang boleh melihat pesanan dan memakai diskon member/poin.
          ...(params.customerId && existingCust ? { customerId: existingCust.id } : {}),
        };

        const newLedger = {
          id: nextSequentialId(prev.ledger, 'FIN', 302),
          time: nowLabel,
          createdAt: nowIso,
          period: 'today' as const,
          category: params.channel === 'POS Walk-in' ? 'Penjualan Offline' : 'Penjualan Aplikasi',
          flowGroup: 'OPERASIONAL' as const,
          desc: `Pesanan #${orderId} — ${cleanCustomerName} (${totalGrams}g bahan)`,
          method: params.payment,
          type: 'INCOME' as const,
          amount: finalTotal,
        };

        const combinedStockDetail = [...etalaseDetailsText, ...usedDetailsText].join(', ');
        const newStockLog = {
          id: `sl_${Date.now()}`,
          time: nowLabel,
          type: 'OUT' as const,
          title: `Pemotongan Otomatis #${orderId} (${cleanCustomerName})`,
          detail: `${combinedStockDetail || 'Penjualan Etalase'} (Bahan baru keluar ${Math.round(totalGrams)}g)`,
        };

        const newActivity = {
          id: `act_${Date.now()}`,
          time: nowLabel,
          actor: params.actorName,
          // Self-order dari pelanggan tidak boleh tercatat sebagai peran staf.
          role: params.channel === 'Mobile Self-Order' ? ('PELANGGAN' as const) : params.actorRole,
          module: params.channel === 'POS Walk-in' ? 'Transaksi & Pembayaran' : 'Penjualan Online',
          action: isUnpaid
            ? `Open Bill #${orderId} (${formatRupiah(subtotal)}) dibuka & memotong ${totalGrams}g stok dapur.`
            : `Transaksi #${orderId} (${formatRupiah(finalTotal)}) memotong ${totalGrams}g stok dapur.`,
        };

        return {
          ...prev,
          menus: updatedMenus,
          ingredients: updatedIngredients,
          etalase: updatedEtalase,
          promos: updatedPromos,
          customers: updatedCustomers,
          orders: [newOrder, ...prev.orders],
          ledger: isUnpaid ? prev.ledger : [newLedger, ...prev.ledger],
          stockLogs: [newStockLog, ...prev.stockLogs],
          activityLogs: [newActivity, ...prev.activityLogs],
        };
      });

      if (orderShortageMsg) {
        showToast(orderShortageMsg, 'warning');
        return null;
      }
      if (createdOrderId) {
        showToast(
          params.paymentStatus === 'UNPAID'
            ? `Open Bill #${createdOrderId} dibuka! Pesanan masuk antrean dapur & stok terpotong ${totalGramsUsed}g (bayar di akhir).`
            : `Pesanan #${createdOrderId} tersimpan! Stok terpotong ${totalGramsUsed}g & Laba Rugi/Neraca diperbarui.`,
          'success'
        );
      }
      return createdOrderId;
    },
    [commit, showToast]
  );

  const appendOrderItems = useCallback(
    (params: {
      orderId: string;
      cart: Record<string, number>;
      customItems?: Array<{ id: string; name: string; price: number; qty: number }>;
      notes?: string;
      actorName: string;
      actorRole: UserRole;
    }): boolean => {
      const itemsList = Object.entries(params.cart).filter(([, qty]) => qty > 0);
      const customList = (params.customItems || []).filter((c) => c.qty > 0 && c.name.trim());
      if (itemsList.length === 0 && customList.length === 0) return false;

      let shortageMsg = '';
      let updatedTotal = 0;
      let totalGramsUsed = 0;
      let success = false;

      commit((prev) => {
        const targetOrder = prev.orders.find((o) => o.id === params.orderId);
        if (!targetOrder) return prev;

        const updatedMenus = prev.menus.map((m) => ({ ...m }));
        const updatedIngredients = prev.ingredients.map((i) => ({ ...i }));
        const updatedEtalase = prev.etalase.map((e) => ({ ...e }));

        let addedSubtotal = 0;
        let totalGrams = 0;
        const gramByIng: Record<string, number> = {};
        const addedItems: { menuId: string; name: string; qty: number; price: number }[] = [];
        const etalaseDetailsText: string[] = [];

        for (const [menuId, qty] of itemsList) {
          const menu = updatedMenus.find((m) => m.id === menuId);
          if (!menu || !menu.available) continue;
          const { hpp, totalGram, breakdown } = computeMenuGramAndHPP(menu, updatedIngredients);
          addedSubtotal += menu.price * qty;
          menu.soldCount += qty;
          addedItems.push({ menuId: menu.id, name: menu.name, qty, price: menu.price });

          if (menu.stockMode === 'ETALASE_BATCH') {
            let et = updatedEtalase.find((e) => e.menuId === menu.id);
            if (!et) {
              et = {
                menuId: menu.id,
                menuName: menu.name,
                category: menu.category,
                cookedQty: 0,
                soldQty: 0,
                wasteQty: 0,
                unitCostHPP: Math.round(hpp),
                totalCookedCost: 0,
                totalSoldCost: 0,
                totalWasteCost: 0,
                lastCookedAt: 'Hari ini, Baru saja',
              };
              updatedEtalase.push(et);
            }
            const availEtalase = Math.max(0, et.cookedQty - et.soldQty - et.wasteQty);
            const fromEtalase = Math.min(availEtalase, qty);
            const shortfall = qty - fromEtalase;

            if (fromEtalase > 0) {
              const remVal = Math.max(0, et.totalCookedCost - et.totalSoldCost - et.totalWasteCost);
              const soldCost =
                fromEtalase === availEtalase ? remVal : (remVal / availEtalase) * fromEtalase;
              et.soldQty += fromEtalase;
              et.totalSoldCost += soldCost;
              etalaseDetailsText.push(`${menu.name} ${fromEtalase} porsi (Etalase)`);
            }
            if (shortfall > 0) {
              const directCost = hpp * shortfall;
              et.cookedQty += shortfall;
              et.soldQty += shortfall;
              et.totalCookedCost += directCost;
              et.totalSoldCost += directCost;
              totalGrams += totalGram * shortfall;
              for (const b of breakdown) {
                gramByIng[b.ingId] = (gramByIng[b.ingId] || 0) + b.gram * shortfall;
              }
              etalaseDetailsText.push(`${menu.name} ${shortfall} porsi (Masak Langsung)`);
            }
          } else {
            totalGrams += totalGram * qty;
            for (const b of breakdown) {
              gramByIng[b.ingId] = (gramByIng[b.ingId] || 0) + b.gram * qty;
            }
          }
        }

        for (const c of customList) {
          addedSubtotal += c.price * c.qty;
          addedItems.push({ menuId: c.id, name: c.name.trim(), qty: c.qty, price: c.price });
        }

        const shortIngs: string[] = [];
        for (const [ingId, g] of Object.entries(gramByIng)) {
          const target = updatedIngredients.find((i) => i.id === ingId);
          if (target) {
            const avail = getRemainingGram(target);
            if (g > avail + 1e-6) {
              shortIngs.push(
                `${target.name} (butuh ${Math.round(g)}${target.unit}, sisa ${Math.round(avail)}${target.unit})`
              );
            }
          }
        }
        if (shortIngs.length > 0) {
          shortageMsg = `Stok bahan tidak cukup untuk tambahan item: ${shortIngs.slice(0, 3).join(', ')}.`;
          return prev;
        }

        const usedDetailsText: string[] = [];
        for (const [ingId, g] of Object.entries(gramByIng)) {
          const target = updatedIngredients.find((i) => i.id === ingId);
          if (target) {
            target.usedGram = Number((target.usedGram + g).toFixed(2));
            usedDetailsText.push(`${target.name} ${g}${target.unit}`);
          }
        }

        const mergedItems = targetOrder.items.map((it) => ({ ...it }));
        for (const add of addedItems) {
          const existing = mergedItems.find((it) => it.menuId === add.menuId);
          if (existing) {
            existing.qty += add.qty;
          } else {
            mergedItems.push(add);
          }
        }

        const newSubtotal = targetOrder.subtotal + addedSubtotal;
        const newTotal = Math.max(0, newSubtotal - targetOrder.discount);
        updatedTotal = newTotal;
        totalGramsUsed = totalGrams;
        success = true;

        const extraNote = params.notes?.trim();
        const combinedNotes = extraNote
          ? targetOrder.notes
            ? `${targetOrder.notes} | +Tambahan: ${extraNote}`
            : `Tambahan: ${extraNote}`
          : targetOrder.notes;

        const nowLabel = 'Hari ini, Baru saja';
        const nowIso = new Date().toISOString();

        const updatedOrders = prev.orders.map((o) =>
          o.id === params.orderId
            ? {
                ...o,
                items: mergedItems,
                subtotal: newSubtotal,
                total: newTotal,
                status: 'Baru' as OrderStatus,
                notes: combinedNotes,
              }
            : o
        );

        const logDetails = [...etalaseDetailsText, ...usedDetailsText].join(', ');
        const newStockLog = {
          id: `sl_${Date.now()}`,
          time: nowLabel,
          type: 'OUT' as const,
          title: `Tambahan Open Bill #${params.orderId} (${targetOrder.customer})`,
          detail: `${logDetails || 'Batch etalase'} (Bahan baru keluar ${Math.round(totalGrams)}g)`,
        };

        const newActivity = {
          id: `act_${Date.now()}`,
          time: nowLabel,
          actor: params.actorName,
          role: params.actorRole,
          module: 'Transaksi & Pembayaran',
          action: `Tambah item ke Open Bill #${params.orderId} (+${formatRupiah(addedSubtotal)} -> Total ${formatRupiah(newTotal)}).`,
        };

        return {
          ...prev,
          menus: updatedMenus,
          ingredients: updatedIngredients,
          etalase: updatedEtalase,
          orders: updatedOrders,
          stockLogs: [newStockLog, ...prev.stockLogs],
          activityLogs: [newActivity, ...prev.activityLogs],
        };
      });

      if (shortageMsg) {
        showToast(shortageMsg, 'warning');
        return false;
      }
      if (success) {
        showToast(
          `Item ditambahkan ke Bill #${params.orderId} (Total ${formatRupiah(updatedTotal)}, stok -${totalGramsUsed}g).`,
          'success'
        );
      }
      return success;
    },
    [commit, showToast]
  );

  const settleOrderPayment = useCallback(
    (params: {
      orderId: string;
      payment: string;
      promoCode?: string;
      actorName: string;
      actorRole: UserRole;
    }): boolean => {
      let settledTotal = 0;
      let success = false;

      commit((prev) => {
        const targetOrder = prev.orders.find((o) => o.id === params.orderId);
        if (!targetOrder || targetOrder.paymentStatus !== 'UNPAID') return prev;

        const subtotal = targetOrder.subtotal;
        const promo = params.promoCode
          ? prev.promos.find(
              (p) => p.code === params.promoCode && p.active && subtotal >= p.minSpend
            )
          : undefined;

        let promoDiscount = 0;
        if (promo && subtotal > 0) {
          promoDiscount =
            promo.type === 'PERCENT'
              ? Math.round((subtotal * promo.value) / 100)
              : promo.value;
          promoDiscount = Math.min(subtotal, promoDiscount);
        }

        const finalTotal = Math.max(0, subtotal - promoDiscount);
        settledTotal = finalTotal;
        success = true;

        const nowLabel = 'Hari ini, Baru saja';
        const nowIso = new Date().toISOString();

        const updatedPromos = prev.promos.map((p) =>
          promo && p.code === promo.code
            ? {
                ...p,
                usageCount: p.usageCount + 1,
                totalDiscountGiven: p.totalDiscountGiven + promoDiscount,
              }
            : p
        );

        const earnedPoints = Math.floor(finalTotal / 1000);
        const anonymousGuest = isAnonymousCustomerName(targetOrder.customer);
        const existingCust = anonymousGuest
          ? undefined
          : prev.customers.find((c) => c.name.toLowerCase() === targetOrder.customer.toLowerCase());
        const updatedCustomers = anonymousGuest
          ? prev.customers
          : existingCust
          ? prev.customers.map((c) =>
              c.id === existingCust.id
                ? {
                    ...c,
                    visits: c.visits + 1,
                    totalSpent: c.totalSpent + finalTotal,
                    loyaltyPoints: c.loyaltyPoints + earnedPoints,
                    lastVisit: nowLabel,
                  }
                : c
            )
          : [
              {
                id: `cust_${prev.customers.length + 1}`,
                name: targetOrder.customer,
                segment: promo?.code === 'MAHASISWA20' ? ('Pelajar/Mahasiswa' as const) : ('Umum' as const),
                phoneMasked: 'Privasi Terlindungi',
                visits: 1,
                totalSpent: finalTotal,
                loyaltyPoints: earnedPoints,
                privacyConsent: true,
                lastVisit: nowLabel,
              },
              ...prev.customers,
            ];

        const updatedOrders = prev.orders.map((o) =>
          o.id === params.orderId
            ? {
                ...o,
                discount: promoDiscount,
                total: finalTotal,
                promoCode: promo ? promo.code : 'NONE',
                payment: params.payment,
                paymentStatus: 'PAID' as const,
              }
            : o
        );

        const newLedger = {
          id: nextSequentialId(prev.ledger, 'FIN', 302),
          time: nowLabel,
          createdAt: nowIso,
          period: 'today' as const,
          type: 'INCOME' as const,
          category: 'Penjualan Offline',
          flowGroup: 'OPERASIONAL' as const,
          desc: `Pelunasan Open Bill #${params.orderId} — ${targetOrder.customer} (${targetOrder.table})`,
          method: params.payment,
          amount: finalTotal,
        };

        const newActivity = {
          id: `act_${Date.now()}`,
          time: nowLabel,
          actor: params.actorName,
          role: params.actorRole,
          module: 'Transaksi & Pembayaran',
          action: `Pelunasan Open Bill #${params.orderId} (${formatRupiah(finalTotal)}) via ${params.payment}.`,
        };

        return {
          ...prev,
          promos: updatedPromos,
          customers: updatedCustomers,
          orders: updatedOrders,
          ledger: [newLedger, ...prev.ledger],
          activityLogs: [newActivity, ...prev.activityLogs],
        };
      });

      if (success) {
        showToast(
          `Open Bill #${params.orderId} lunas (${formatRupiah(settledTotal)}) via ${params.payment}! Buku kas diperbarui.`,
          'success'
        );
      } else {
        showToast(`Gagal melunasi Open Bill #${params.orderId}. Pesanan tidak ditemukan atau sudah lunas.`, 'error');
      }
      return success;
    },
    [commit, showToast]
  );

  const restoreStockForItems = (
    itemsToRestore: { menuId: string; name: string; qty: number }[],
    updatedMenus: AppState['menus'],
    updatedIngredients: AppState['ingredients'],
    updatedEtalase: AppState['etalase']
  ) => {
    let totalRestoredGrams = 0;
    const restoredDetails: string[] = [];

    for (const item of itemsToRestore) {
      const menu = updatedMenus.find((m) => m.id === item.menuId);
      if (!menu) continue;
      menu.soldCount = Math.max(0, menu.soldCount - item.qty);
      const { hpp, totalGram, breakdown } = computeMenuGramAndHPP(menu, updatedIngredients);

      if (menu.stockMode === 'ETALASE_BATCH') {
        const et = updatedEtalase.find((e) => e.menuId === menu.id);
        if (et) {
          et.soldQty = Math.max(0, et.soldQty - item.qty);
          et.totalSoldCost = Math.max(0, et.totalSoldCost - Math.round(hpp) * item.qty);
          restoredDetails.push(`${menu.name} ${item.qty} porsi (Etalase)`);
          continue;
        }
      }

      totalRestoredGrams += totalGram * item.qty;
      for (const b of breakdown) {
        const target = updatedIngredients.find((i) => i.id === b.ingId);
        if (target) {
          target.usedGram = Math.max(0, Number((target.usedGram - b.gram * item.qty).toFixed(2)));
        }
      }
      restoredDetails.push(`${item.name} ${item.qty}×`);
    }

    return { totalRestoredGrams, restoredDetails };
  };

  const adjustOpenBillItem = useCallback(
    (params: {
      orderId: string;
      menuId: string;
      delta: number;
      actorName: string;
      actorRole: UserRole;
    }): boolean => {
      if (params.delta === 0) return false;
      if (params.delta > 0) {
        return appendOrderItems({
          orderId: params.orderId,
          cart: { [params.menuId]: params.delta },
          actorName: params.actorName,
          actorRole: params.actorRole,
        });
      }

      let blockedMsg = '';
      let updatedTotal = 0;
      let restoredGrams = 0;
      let targetName = '';
      let success = false;

      commit((prev) => {
        const targetOrder = prev.orders.find((o) => o.id === params.orderId);
        if (!targetOrder || targetOrder.paymentStatus !== 'UNPAID') return prev;

        const existingItem = targetOrder.items.find((it) => it.menuId === params.menuId);
        if (!existingItem) return prev;

        const removeQty = Math.min(existingItem.qty, Math.abs(params.delta));
        const newQty = existingItem.qty - removeQty;
        if (newQty === 0 && targetOrder.items.length === 1) {
          blockedMsg = 'Minimal 1 item di Open Bill. Gunakan tombol Batalkan Bill jika ingin membatalkan seluruh pesanan.';
          return prev;
        }

        const updatedMenus = prev.menus.map((m) => ({ ...m }));
        const updatedIngredients = prev.ingredients.map((i) => ({ ...i }));
        const updatedEtalase = prev.etalase.map((e) => ({ ...e }));

        const { totalRestoredGrams, restoredDetails } = restoreStockForItems(
          [{ menuId: existingItem.menuId, name: existingItem.name, qty: removeQty }],
          updatedMenus,
          updatedIngredients,
          updatedEtalase
        );

        const nextItems = targetOrder.items
          .map((it) => (it.menuId === params.menuId ? { ...it, qty: newQty } : it))
          .filter((it) => it.qty > 0);
        const newSubtotal = nextItems.reduce((sum, it) => sum + it.price * it.qty, 0);
        const newTotal = Math.max(0, newSubtotal - targetOrder.discount);

        updatedTotal = newTotal;
        restoredGrams = totalRestoredGrams;
        targetName = existingItem.name;
        success = true;

        const nowLabel = 'Hari ini, Baru saja';
        const updatedOrders = prev.orders.map((o) =>
          o.id === params.orderId
            ? { ...o, items: nextItems, subtotal: newSubtotal, total: newTotal }
            : o
        );

        const newStockLog = {
          id: `sl_${Date.now()}`,
          time: nowLabel,
          type: 'IN' as const,
          title: `Koreksi Open Bill #${params.orderId} (${targetOrder.customer})`,
          detail: `Pengurangan ${restoredDetails.join(', ')} (Stok kembali ${Math.round(totalRestoredGrams)}g)`,
        };

        const newActivity = {
          id: `act_${Date.now()}`,
          time: nowLabel,
          actor: params.actorName,
          role: params.actorRole,
          module: 'Transaksi & Pembayaran',
          action: `Kurangi ${removeQty}× ${existingItem.name} dari Open Bill #${params.orderId} (Total ${formatRupiah(newTotal)}).`,
        };

        return {
          ...prev,
          menus: updatedMenus,
          ingredients: updatedIngredients,
          etalase: updatedEtalase,
          orders: updatedOrders,
          stockLogs: [newStockLog, ...prev.stockLogs],
          activityLogs: [newActivity, ...prev.activityLogs],
        };
      });

      if (blockedMsg) {
        showToast(blockedMsg, 'warning');
        return false;
      }
      if (success) {
        showToast(
          `${targetName} dikurangi dari Bill #${params.orderId} (Total ${formatRupiah(updatedTotal)}, stok +${Math.round(restoredGrams)}g).`,
          'success'
        );
      }
      return success;
    },
    [appendOrderItems, commit, showToast]
  );

  const cancelOpenBill = useCallback(
    (params: { orderId: string; actorName: string; actorRole: UserRole }): boolean => {
      let success = false;
      let restoredGrams = 0;

      commit((prev) => {
        const targetOrder = prev.orders.find((o) => o.id === params.orderId);
        if (!targetOrder || targetOrder.paymentStatus !== 'UNPAID') return prev;

        const updatedMenus = prev.menus.map((m) => ({ ...m }));
        const updatedIngredients = prev.ingredients.map((i) => ({ ...i }));
        const updatedEtalase = prev.etalase.map((e) => ({ ...e }));

        const { totalRestoredGrams, restoredDetails } = restoreStockForItems(
          targetOrder.items,
          updatedMenus,
          updatedIngredients,
          updatedEtalase
        );

        restoredGrams = totalRestoredGrams;
        success = true;
        const nowLabel = 'Hari ini, Baru saja';

        const newStockLog = {
          id: `sl_${Date.now()}`,
          time: nowLabel,
          type: 'IN' as const,
          title: `Pembatalan Open Bill #${params.orderId} (${targetOrder.customer})`,
          detail: `Retur penuh: ${restoredDetails.join(', ')} (Stok kembali ${Math.round(totalRestoredGrams)}g)`,
        };

        const newActivity = {
          id: `act_${Date.now()}`,
          time: nowLabel,
          actor: params.actorName,
          role: params.actorRole,
          module: 'Transaksi & Pembayaran',
          action: `Membatalkan Open Bill #${params.orderId} (${formatRupiah(targetOrder.total)}).`,
        };

        return {
          ...prev,
          menus: updatedMenus,
          ingredients: updatedIngredients,
          etalase: updatedEtalase,
          orders: prev.orders.filter((o) => o.id !== params.orderId),
          stockLogs: [newStockLog, ...prev.stockLogs],
          activityLogs: [newActivity, ...prev.activityLogs],
        };
      });

      if (success) {
        showToast(
          `Open Bill #${params.orderId} dibatalkan & stok kembali +${Math.round(restoredGrams)}g.`,
          'success'
        );
      }
      return success;
    },
    [commit, showToast]
  );

  const updateOrderStatus = useCallback(
    (orderId: string, nextStatus: OrderStatus, actorName: string, actorRole: UserRole) => {
      commit((prev) => ({
        ...prev,
        orders: prev.orders.map((o) => (o.id === orderId ? { ...o, status: nextStatus } : o)),
        activityLogs: [
          {
            id: `act_${Date.now()}`,
            time: 'Hari ini, Baru saja',
            actor: actorName,
            role: actorRole,
            module: 'Transaksi & Pembayaran',
            action: `Mengubah status pesanan #${orderId} menjadi "${nextStatus}".`,
          },
          ...prev.activityLogs,
        ],
      }));
      showToast(`Status pesanan #${orderId} diperbarui menjadi "${nextStatus}".`);
    },
    [commit, showToast]
  );

  const toggleMenuAvailability = useCallback(
    (menuId: string, actorName: string, actorRole: UserRole) => {
      let targetName = '';
      let nextAvail = true;
      commit((prev) => ({
        ...prev,
        menus: prev.menus.map((m) => {
          if (m.id === menuId) {
            targetName = m.name;
            nextAvail = !m.available;
            return { ...m, available: nextAvail };
          }
          return m;
        }),
        activityLogs: [
          {
            id: `act_${Date.now()}`,
            time: 'Hari ini, Baru saja',
            actor: actorName,
            role: actorRole,
            module: 'Produk & Inventori',
            action: `Status menu "${targetName}" diubah menjadi ${nextAvail ? 'Tersedia' : 'Habis'}.`,
          },
          ...prev.activityLogs,
        ],
      }));
      showToast(`Stok menu "${targetName}" kini ${nextAvail ? 'Tersedia' : 'Habis'} di HP Pelanggan.`);
    },
    [commit, showToast]
  );

  const addMenu = useCallback(
    (
      data: {
        name: string;
        category: MenuItem['category'];
        stockMode?: MenuItem['stockMode'];
        price: number;
        variantPrices?: { PANAS?: number; DINGIN?: number };
        desc: string;
        image?: string;
        recipe: Array<{ ingId: string; gram: number }>;
      },
      actorName: string,
      actorRole: UserRole
    ) => {
      const imgMap: Record<MenuItem['category'], string> = {
        Coffee: '/images/kopi-susu.svg',
        'Milk Base': '/images/milk-base.svg',
        Juice: '/images/juice.svg',
        Mocktail: '/images/mocktail.svg',
        Tea: '/images/teh-leci.svg',
        Dessert: '/images/dessert.svg',
        Makanan: '/images/ayam-bakar.svg',
      };
      const mode: MenuItem['stockMode'] =
        data.stockMode || (data.category === 'Makanan' ? 'ETALASE_BATCH' : 'DIRECT_BOM');
      commit((prev) => {
        const newId = `m${prev.menus.length + 1}`;
        const hpp = computeMenuGramAndHPP(
          {
            id: newId,
            name: data.name,
            category: data.category,
            stockMode: mode,
            price: data.price,
            badge: 'Menu Baru',
            desc: data.desc,
            image: imgMap[data.category],
            available: true,
            soldCount: 0,
            recipe: data.recipe,
          },
          prev.ingredients
        ).hpp;
        return {
          ...prev,
          menus: [
            ...prev.menus,
            {
              id: newId,
              name: data.name,
              category: data.category,
              stockMode: mode,
              price: data.price,
              ...(data.variantPrices ? { variantPrices: data.variantPrices } : {}),
              badge: 'Menu Baru',
              desc:
                data.desc ||
                `Menu ${data.category.toLowerCase()} spesial Dapoer Katendjo dengan takaran gramasi standar.`,
              image: data.image?.trim() || imgMap[data.category],
              available: true,
              soldCount: 0,
              recipe: data.recipe,
            },
          ],
          etalase:
            mode === 'ETALASE_BATCH'
              ? [
                  ...(prev.etalase || []),
                  {
                    menuId: newId,
                    menuName: data.name,
                    category: data.category,
                    cookedQty: 0,
                    soldQty: 0,
                    wasteQty: 0,
                    unitCostHPP: Math.round(hpp),
                    totalCookedCost: 0,
                    totalSoldCost: 0,
                    totalWasteCost: 0,
                    lastCookedAt: 'Belum dimasak',
                  },
                ]
              : prev.etalase || [],
          activityLogs: [
            {
              id: `act_${Date.now()}`,
              time: 'Hari ini, Baru saja',
              actor: actorName,
              role: actorRole,
              module: 'Produk & Inventori',
              action: `Menambahkan menu baru "${data.name}" (${formatRupiah(data.price)} · ${
                mode === 'ETALASE_BATCH' ? 'Stok Etalase Resto' : 'Racik Langsung Kafe'
              }).`,
            },
            ...prev.activityLogs,
          ],
        };
      });
      showToast(`Menu "${data.name}" ditambahkan & langsung tampil di etalase mobile!`);
    },
    [commit, showToast]
  );

  const cookToEtalase = useCallback(
    (menuId: string, batchQty: number, actorName: string, actorRole: UserRole) => {
      if (batchQty <= 0) return;
      let cookedTitle = '';
      let shortageError = '';
      commit((prev) => {
        const menu = prev.menus.find((m) => m.id === menuId);
        if (!menu) return prev;

        const cap = checkRecipeCapacity(menu, prev.ingredients, batchQty);
        if (!cap.ok) {
          const shortList = cap.shortages
            .map(
              (s) =>
                `${s.name} (butuh ${Math.round(s.required)}${s.unit}, sisa ${Math.round(s.available)}${s.unit})`
            )
            .join(', ');
          shortageError = `Gagal masak ${batchQty} porsi ${menu.name}! Bahan baku kurang (Maksimal saat ini: ${cap.maxPortions} porsi) — ${shortList}.`;
          return prev;
        }

        cookedTitle = menu.name;
        const { hpp, breakdown } = computeMenuGramAndHPP(menu, prev.ingredients);
        const batchCost = hpp * batchQty;
        const usedMap: Record<string, number> = {};
        const detailParts: string[] = [];

        for (const b of breakdown) {
          usedMap[b.ingId] = (usedMap[b.ingId] || 0) + b.gram * batchQty;
          detailParts.push(`${b.name} ${Math.round(b.gram * batchQty)}${b.unit}`);
        }

        const updatedIngredients = prev.ingredients.map((i) =>
          usedMap[i.id] ? { ...i, usedGram: Number((i.usedGram + usedMap[i.id]).toFixed(2)) } : i
        );

        const prevEtalase = prev.etalase || [];
        const exists = prevEtalase.some((e) => e.menuId === menu.id);
        const updatedEtalase = exists
          ? prevEtalase.map((e) =>
              e.menuId === menu.id
                ? {
                    ...e,
                    cookedQty: e.cookedQty + batchQty,
                    unitCostHPP: Math.round(hpp),
                    totalCookedCost: e.totalCookedCost + batchCost,
                    lastCookedAt: 'Hari ini, Baru saja',
                  }
                : e
            )
          : [
              ...prevEtalase,
              {
                menuId: menu.id,
                menuName: menu.name,
                category: menu.category,
                cookedQty: batchQty,
                soldQty: 0,
                wasteQty: 0,
                unitCostHPP: Math.round(hpp),
                totalCookedCost: batchCost,
                totalSoldCost: 0,
                totalWasteCost: 0,
                lastCookedAt: 'Hari ini, Baru saja',
              },
            ];

        return {
          ...prev,
          ingredients: updatedIngredients,
          etalase: updatedEtalase,
          stockLogs: [
            {
              id: `sl_${Date.now()}`,
              time: 'Hari ini, Baru saja',
              type: 'OUT',
              title: `Masak Batch Etalase: ${menu.name} (+${batchQty} porsi)`,
              detail: `Bahan dipindah ke etalase (${detailParts.join(', ')}) · Nilai aset ${formatRupiah(batchCost)}`,
            },
            ...prev.stockLogs,
          ],
          activityLogs: [
            {
              id: `act_${Date.now()}`,
              time: 'Hari ini, Baru saja',
              actor: actorName,
              role: actorRole,
              module: 'Produk & Inventori',
              action: `Memasak ${batchQty} porsi ${menu.name} ke Stok Etalase Resto (HPP ${formatRupiah(batchCost)}).`,
            },
            ...prev.activityLogs,
          ],
        };
      });
      if (shortageError) {
        showToast(shortageError, 'warning');
        return;
      }
      if (cookedTitle) {
        showToast(`${batchQty} porsi "${cookedTitle}" selesai dimasak & masuk Stok Etalase Resto!`);
      }
    },
    [commit, showToast]
  );

  const wasteEtalase = useCallback(
    (menuId: string, qty: number, reason: string, actorName: string, actorRole: UserRole) => {
      if (qty <= 0) return;
      let targetName = '';
      let actualWaste = 0;
      commit((prev) => {
        const prevEtalase = prev.etalase || [];
        const et = prevEtalase.find((e) => e.menuId === menuId);
        if (!et) return prev;
        const avail = Math.max(0, et.cookedQty - et.soldQty - et.wasteQty);
        actualWaste = Math.min(avail, qty);
        if (actualWaste <= 0) return prev;
        targetName = et.menuName;
        const remVal = Math.max(0, et.totalCookedCost - et.totalSoldCost - et.totalWasteCost);
        const wCost = actualWaste === avail ? remVal : (remVal / avail) * actualWaste;

        const updatedEtalase = prevEtalase.map((e) =>
          e.menuId === menuId
            ? {
                ...e,
                wasteQty: e.wasteQty + actualWaste,
                totalWasteCost: e.totalWasteCost + wCost,
              }
            : e
        );

        return {
          ...prev,
          etalase: updatedEtalase,
          stockLogs: [
            {
              id: `sl_${Date.now()}`,
              time: 'Hari ini, Baru saja',
              type: 'WASTE',
              title: `Sisa / Waste Etalase: ${et.menuName} (-${actualWaste} porsi)`,
              detail: `${reason || 'Sisa tidak terjual akhir shift'} · Beban Waste ${formatRupiah(wCost)}`,
            },
            ...prev.stockLogs,
          ],
          activityLogs: [
            {
              id: `act_${Date.now()}`,
              time: 'Hari ini, Baru saja',
              actor: actorName,
              role: actorRole,
              module: 'Produk & Inventori',
              action: `Mencatat ${actualWaste} porsi waste etalase ${et.menuName} (${formatRupiah(wCost)}).`,
            },
            ...prev.activityLogs,
          ],
        };
      });
      if (actualWaste > 0) {
        showToast(`${actualWaste} porsi sisa "${targetName}" dicatat ke Beban Waste.`, 'warning');
      } else {
        showToast('Tidak ada porsi tersisa di Etalase untuk menu ini.', 'warning');
      }
    },
    [commit, showToast]
  );

  const updateMenuPrice = useCallback(
    (
      menuId: string,
      newPrice: number,
      actorName: string,
      actorRole: UserRole,
      variantPrices?: { PANAS?: number; DINGIN?: number }
    ) => {
      commit((prev) => ({
        ...prev,
        menus: prev.menus.map((m) =>
          m.id === menuId
            ? {
                ...m,
                price: newPrice,
                variantPrices: variantPrices || undefined,
              }
            : m
        ),
        activityLogs: [
          {
            id: `act_${Date.now()}`,
            time: 'Hari ini, Baru saja',
            actor: actorName,
            role: actorRole,
            module: 'Produk & Inventori',
            action: `Memperbarui harga menu ID ${menuId} menjadi ${formatRupiah(newPrice)}${
              variantPrices
                ? ` (Panas ${formatRupiah(variantPrices.PANAS || newPrice)}, Dingin ${formatRupiah(variantPrices.DINGIN || newPrice)})`
                : ''
            }.`,
          },
          ...prev.activityLogs,
        ],
      }));
      showToast(`Harga menu berhasil diperbarui ke ${formatRupiah(newPrice)}.`);
    },
    [commit, showToast]
  );

  const updateMenuRecipe = useCallback(
    (
      menuId: string,
      recipe: Array<{ ingId: string; gram: number }>,
      actorName: string,
      actorRole: UserRole
    ) => {
      const cleaned = recipe.filter((r) => r.ingId && r.gram > 0);
      let updatedName = menuId;
      commit((prev) => ({
        ...prev,
        menus: prev.menus.map((m) => {
          if (m.id === menuId) {
            updatedName = m.name;
            return { ...m, recipe: cleaned };
          }
          return m;
        }),
        activityLogs: [
          {
            id: `act_${Date.now()}`,
            time: 'Hari ini, Baru saja',
            actor: actorName,
            role: actorRole,
            module: 'Produk & Inventori',
            action: `Memperbarui komposisi resep "${updatedName}" (${cleaned.length} bahan baku).`,
          },
          ...prev.activityLogs,
        ],
      }));
      showToast(`Resep "${updatedName}" diperbarui. Penjualan otomatis memotong ${cleaned.length} bahan.`);
    },
    [commit, showToast]
  );

  const updateMenuImage = useCallback(
    (menuId: string, imageUrl: string, actorName: string, actorRole: UserRole) => {
      let updatedName = menuId;
      commit((prev) => ({
        ...prev,
        menus: prev.menus.map((m) => {
          if (m.id === menuId) {
            updatedName = m.name;
            return { ...m, image: imageUrl };
          }
          return m;
        }),
        activityLogs: [
          {
            id: `act_${Date.now()}`,
            time: 'Hari ini, Baru saja',
            actor: actorName,
            role: actorRole,
            module: 'Produk & Inventori',
            action: `Memperbarui foto produk menu "${updatedName}".`,
          },
          ...prev.activityLogs,
        ],
      }));
      showToast(`Foto produk "${updatedName}" diperbarui & tampil di etalase!`);
    },
    [commit, showToast]
  );

  const restockIngredient = useCallback(
    (
      params: {
        ingId: string;
        addGram: number;
        totalCost: number;
        payMethod: 'Tunai / Kas' | 'Tunai (Kas Pribadi / Owner)' | 'Transfer Bank' | 'Utang Supplier (Tempo)';
        supplierId: string;
      },
      actorName: string,
      actorRole: UserRole
    ) => {
      commit((prev) => {
        const ing = prev.ingredients.find((i) => i.id === params.ingId);
        const sup = prev.suppliers.find((s) => s.id === params.supplierId) || prev.suppliers[0];
        if (!ing || params.addGram <= 0 || params.totalCost <= 0) return prev;

        const currentRem = getRemainingGram(ing);
        const currentVal = currentRem * ing.costPerGram;
        const newTotalGram = currentRem + params.addGram;
        // Pertahankan presisi pecahan costPerGram agar nilai persediaan di Neraca seimbang eksak
        const nextCostPerGram = (currentVal + params.totalCost) / newTotalGram;

        const updatedIngredients = prev.ingredients.map((i) =>
          i.id === ing.id
            ? {
                ...i,
                costPerGram: nextCostPerGram,
                restockGram: i.restockGram + params.addGram,
              }
            : i
        );

        const isDebt = params.payMethod === 'Utang Supplier (Tempo)';
        const updatedSuppliers = prev.suppliers.map((s) =>
          s.id === sup.id
            ? {
                ...s,
                totalPurchased: s.totalPurchased + params.totalCost,
                outstandingDebt: isDebt ? s.outstandingDebt + params.totalCost : s.outstandingDebt,
              }
            : s
        );

        const nowLabel = 'Hari ini, Baru saja';
        const nextLedger = isDebt
          ? prev.ledger
          : [
              {
                id: nextSequentialId(prev.ledger, 'FIN', 302),
                time: nowLabel,
                createdAt: new Date().toISOString(),
                period: 'today' as const,
                category: 'Belanja Stok Bahan Baku',
                flowGroup: 'OPERASIONAL' as const,
                desc: `Restock ${ing.name} (+${formatGram(params.addGram, ing.unit)}) — ${sup.name}`,
                method: params.payMethod,
                type: 'EXPENSE' as const,
                amount: params.totalCost,
              },
              ...prev.ledger,
            ];

        return {
          ...prev,
          ingredients: updatedIngredients,
          suppliers: updatedSuppliers,
          purchases: [
            {
              id: `PO-${202 + prev.purchases.length}`,
              time: nowLabel,
              supplierId: sup.id,
              supplierName: sup.name,
              ingId: ing.id,
              ingName: ing.name,
              qtyGram: params.addGram,
              totalCost: params.totalCost,
              payMethod: params.payMethod,
            },
            ...prev.purchases,
          ],
          ledger: nextLedger,
          stockLogs: [
            {
              id: `sl_${Date.now()}`,
              time: nowLabel,
              type: 'IN',
              title: `Restock ${ing.name} (+${formatGram(params.addGram, ing.unit)})`,
              detail: `Supplier: ${sup.name} • Biaya ${formatRupiah(params.totalCost)} (${params.payMethod})`,
            },
            ...prev.stockLogs,
          ],
          activityLogs: [
            {
              id: `act_${Date.now()}`,
              time: nowLabel,
              actor: actorName,
              role: actorRole,
              module: 'Produk & Inventori',
              action: `Restock ${ing.name} +${formatGram(params.addGram, ing.unit)} (${formatRupiah(params.totalCost)}).`,
            },
            ...prev.activityLogs,
          ],
        };
      });
      showToast('Stok bahan baku bertambah & Neraca Persediaan otomatis seimbang!');
    },
    [commit, showToast]
  );

  const recordOpnameWaste = useCallback(
    (
      params: { ingId: string; lossGram: number; reason: string },
      actorName: string,
      actorRole: UserRole
    ) => {
      let actualLoss = 0;
      let ingName = '';
      commit((prev) => {
        const ing = prev.ingredients.find((i) => i.id === params.ingId);
        if (!ing || params.lossGram <= 0) return prev;
        const avail = getRemainingGram(ing);
        actualLoss = Math.min(avail, params.lossGram);
        if (actualLoss <= 0) {
          ingName = ing.name;
          return prev;
        }
        ingName = ing.name;
        const lossVal = actualLoss * ing.costPerGram;
        return {
          ...prev,
          ingredients: prev.ingredients.map((i) =>
            i.id === ing.id ? { ...i, wasteGram: i.wasteGram + actualLoss } : i
          ),
          stockLogs: [
            {
              id: `sl_${Date.now()}`,
              time: 'Hari ini, Baru saja',
              type: 'WASTE',
              title: `Stok Opname / Susut: ${ing.name} (-${actualLoss}${ing.unit})`,
              detail: `${params.reason} • Beban susut HPP: ${formatRupiah(lossVal)}`,
            },
            ...prev.stockLogs,
          ],
          activityLogs: [
            {
              id: `act_${Date.now()}`,
              time: 'Hari ini, Baru saja',
              actor: actorName,
              role: actorRole,
              module: 'Produk & Inventori',
              action: `Catat stok opname/susut ${ing.name} -${actualLoss}${ing.unit} (${params.reason}).`,
            },
            ...prev.activityLogs,
          ],
        };
      });
      if (actualLoss <= 0) {
        showToast(`Stok ${ingName || 'bahan'} sudah 0, tidak bisa dikurangi lagi.`, 'warning');
      } else {
        showToast('Koreksi stok opname dicatat ke HPP & mengurangi nilai persediaan.', 'success');
      }
    },
    [commit, showToast]
  );

  const addSupplier = useCallback(
    (
      sup: {
        name: string;
        category: string;
        contact: string;
        paymentTerm: string;
      },
      actorName: string,
      actorRole: UserRole
    ) => {
      if (!sup.name.trim()) return;
      commit((prev) => {
        const nextNum = prev.suppliers.length + 1;
        const newSup = {
          id: `sup_${Date.now()}`,
          code: `SUP-0${nextNum}`,
          name: sup.name.trim(),
          category: sup.category.trim() || 'Bahan Baku Umum',
          contact: sup.contact.trim() || '-',
          paymentTerm: sup.paymentTerm.trim() || 'Tunai / Tempo 7 Hari',
          totalPurchased: 0,
          outstandingDebt: 0,
        };
        return {
          ...prev,
          suppliers: [newSup, ...prev.suppliers],
          activityLogs: [
            {
              id: `act_${Date.now()}`,
              time: 'Hari ini, Baru saja',
              actor: actorName,
              role: actorRole,
              module: 'Pelanggan & Supplier',
              action: `Menambahkan supplier baru: ${newSup.name} (${newSup.category}).`,
            },
            ...prev.activityLogs,
          ],
        };
      });
      showToast(`Supplier "${sup.name.trim()}" berhasil ditambahkan.`, 'success');
    },
    [commit, showToast]
  );

  const paySupplierDebt = useCallback(
    (supplierId: string, amount: number, method: string, actorName: string, actorRole: UserRole) => {
      commit((prev) => {
        const sup = prev.suppliers.find((s) => s.id === supplierId);
        if (!sup || amount <= 0) return prev;
        const payAmt = Math.min(sup.outstandingDebt, amount);
        if (payAmt <= 0) return prev;
        return {
          ...prev,
          suppliers: prev.suppliers.map((s) =>
            s.id === supplierId ? { ...s, outstandingDebt: s.outstandingDebt - payAmt } : s
          ),
          ledger: [
            {
              id: nextSequentialId(prev.ledger, 'FIN', 302),
              time: 'Hari ini, Baru saja',
              createdAt: new Date().toISOString(),
              period: 'today',
              category: 'Pelunasan Utang Supplier',
              flowGroup: 'OPERASIONAL',
              desc: `Pembayaran utang tempo ke ${sup.name}`,
              method,
              type: 'EXPENSE',
              amount: payAmt,
            },
            ...prev.ledger,
          ],
          activityLogs: [
            {
              id: `act_${Date.now()}`,
              time: 'Hari ini, Baru saja',
              actor: actorName,
              role: actorRole,
              module: 'Pelanggan & Supplier',
              action: `Melunasi utang supplier ${sup.name} sebesar ${formatRupiah(payAmt)}.`,
            },
            ...prev.activityLogs,
          ],
        };
      });
      showToast('Pelunasan utang supplier tercatat di Buku Kas & mengurangi Kewajiban Neraca.');
    },
    [commit, showToast]
  );

  const addLedgerEntry = useCallback(
    (
      entry: {
        type: 'INCOME' | 'EXPENSE';
        category: string;
        flowGroup: CashFlowCategory;
        desc: string;
        amount: number;
        method: string;
      },
      actorName: string,
      actorRole: UserRole
    ) => {
      commit((prev) => ({
        ...prev,
        ledger: [
          {
            id: nextSequentialId(prev.ledger, 'FIN', 302),
            time: 'Hari ini, Baru saja',
            createdAt: new Date().toISOString(),
            period: 'today',
            ...entry,
          },
          ...prev.ledger,
        ],
        activityLogs: [
          {
            id: `act_${Date.now()}`,
            time: 'Hari ini, Baru saja',
            actor: actorName,
            role: actorRole,
            module: 'Laporan & Pembukuan',
            action: `Mencatat jurnal kas ${entry.type === 'INCOME' ? 'masuk' : 'keluar'} (${entry.category}): ${formatRupiah(entry.amount)}.`,
          },
          ...prev.activityLogs,
        ],
      }));
      showToast('Catatan kas tersimpan & otomatis memperbarui Laba Rugi, Arus Kas, dan Neraca!');
    },
    [commit, showToast]
  );

  const addFixedAsset = useCallback(
    (
      data: {
        code: string;
        name: string;
        category: AssetCategory;
        acquisitionDate: string;
        cost: number;
        residualValue: number;
        usefulLifeYears: number;
        method: DepreciationMethod;
        paidWithCash: boolean;
      },
      actorName: string,
      actorRole: UserRole
    ) => {
      commit((prev) => {
        const newAsset = {
          id: `ast_${prev.fixedAssets.length + 1}`,
          code: data.code,
          name: data.name,
          category: data.category,
          acquisitionDate: data.acquisitionDate,
          cost: data.cost,
          residualValue: data.residualValue,
          usefulLifeYears: data.usefulLifeYears,
          method: data.method,
          monthsDepreciatedBeforePeriod: 0,
          includeMonthlyDepInPeriod: true,
        };
        const nextLedger = data.paidWithCash
          ? [
              {
                id: nextSequentialId(prev.ledger, 'FIN', 302),
                time: 'Hari ini, Baru saja',
                createdAt: new Date().toISOString(),
                period: 'today' as const,
                category: 'Pembelian Aset Tetap',
                flowGroup: 'INVESTASI' as const,
                desc: `Pembelian aset ${data.code} — ${data.name}`,
                method: 'Transfer Bank',
                type: 'EXPENSE' as const,
                amount: data.cost,
              },
              ...prev.ledger,
            ]
          : prev.ledger;

        return {
          ...prev,
          fixedAssets: [...prev.fixedAssets, newAsset],
          ledger: nextLedger,
          baseOwnerCapitalOffset: data.paidWithCash
            ? prev.baseOwnerCapitalOffset
            : prev.baseOwnerCapitalOffset + data.cost,
          activityLogs: [
            {
              id: `act_${Date.now()}`,
              time: 'Hari ini, Baru saja',
              actor: actorName,
              role: actorRole,
              module: 'Laporan & Pembukuan',
              action: `Mendaftarkan aset tetap ${data.code} (${data.name}) senilai ${formatRupiah(data.cost)}.`,
            },
            ...prev.activityLogs,
          ],
        };
      });
      showToast(`Aset "${data.name}" ditambahkan! Penyusutan otomatis terhubung ke Laba Rugi.`);
    },
    [commit, showToast]
  );

  const toggleAssetMethod = useCallback(
    (assetId: string) => {
      commit((prev) => ({
        ...prev,
        fixedAssets: prev.fixedAssets.map((a) =>
          a.id === assetId
            ? {
                ...a,
                method: a.method === 'STRAIGHT_LINE' ? 'DOUBLE_DECLINING' : 'STRAIGHT_LINE',
              }
            : a
        ),
      }));
      showToast('Metode penyusutan aset diperbarui & langsung dihitung ulang di Laba Rugi.');
    },
    [commit, showToast]
  );

  const togglePromo = useCallback(
    (code: string) => {
      commit((prev) => ({
        ...prev,
        promos: prev.promos.map((p) => (p.code === code ? { ...p, active: !p.active } : p)),
      }));
      showToast(`Status promo ${code} diperbarui.`);
    },
    [commit, showToast]
  );

  const addPromo = useCallback(
    (promo: Omit<PromoVoucher, 'usageCount' | 'totalDiscountGiven'>) => {
      commit((prev) => ({
        ...prev,
        promos: [
          ...prev.promos,
          { ...promo, code: promo.code.toUpperCase().trim(), usageCount: 0, totalDiscountGiven: 0 },
        ],
      }));
      showToast(`Voucher promo ${promo.code.toUpperCase()} ditambahkan!`);
    },
    [commit, showToast]
  );

  const addShiftReconciliation = useCallback(
    (rec: {
      cashier: string;
      shiftName: string;
      systemCash: number;
      actualCash: number;
      systemQris: number;
      actualQris: number;
      note: string;
    }) => {
      commit((prev) => ({
        ...prev,
        shiftReconciliations: [
          {
            id: `SHF-0${prev.shiftReconciliations.length + 1}`,
            time: 'Hari ini, Baru saja',
            ...rec,
            diffCash: rec.actualCash - rec.systemCash,
            diffQris: rec.actualQris - rec.systemQris,
          },
          ...prev.shiftReconciliations,
        ],
      }));
      showToast('Rekonsiliasi shift kasir tersimpan!');
    },
    [commit, showToast]
  );

  const addEmployee = useCallback(
    (emp: Omit<Employee, 'id'>) => {
      // PIN tidak masuk ke state; dikirim terpisah ke server dan disimpan sebagai hash.
      const { pin, ...rest } = emp;
      // ID unik dibuat sekali di luar updater. Dulu ID = jumlah pegawai + 1 dihitung di dalam updater,
      // sehingga saat penyimpanan diulang (bentrok 409) ID bisa berubah atau sama dengan pegawai yang
      // baru ditambahkan perangkat lain, dan PIN terpasang ke akun yang salah.
      const newId = `emp_${crypto.randomUUID().slice(0, 8)}`;
      commit((prev) =>
        prev.employees.some((e) => e.id === newId)
          ? prev
          : { ...prev, employees: [...prev.employees, { ...rest, id: newId }] }
      );
      if (pin) {
        // PIN baru dikirim setelah data pegawainya benar-benar tersimpan di server.
        void (async () => {
          await waitForSync();
          if (!stateRef.current.employees.some((e) => e.id === newId)) {
            showToast('Data pegawai baru belum tersimpan, jadi PIN belum dipasang. Silakan ulangi.', 'error');
            return;
          }
          await setStaffPin(newId, pin);
        })().catch((err) => showToast(extractApiError(err, 'PIN pegawai baru belum tersimpan di server.'), 'error'));
      }
      showToast(`Staf "${emp.name}" (${emp.roleLabel}) berhasil ditambahkan.`);
    },
    [commit, showToast, waitForSync]
  );

  const toggleEmployeeStatus = useCallback(
    (empId: string) => {
      commit((prev) => ({
        ...prev,
        employees: prev.employees.map((e) =>
          e.id === empId ? { ...e, status: e.status === 'Aktif' ? 'Libur' : 'Aktif' } : e
        ),
      }));
    },
    [commit]
  );

  const updateEmployee = useCallback(
    (empId: string, fullPatch: Partial<Employee>) => {
      const { pin, ...patch } = fullPatch;
      let targetName = empId;
      commit((prev) => ({
        ...prev,
        employees: prev.employees.map((e) => {
          if (e.id === empId) {
            targetName = patch.name || e.name;
            return { ...e, ...patch };
          }
          return e;
        }),
      }));
      if (pin) {
        void setStaffPin(empId, pin).catch((err) =>
          showToast(extractApiError(err, 'PIN baru belum tersimpan di server.'), 'error')
        );
      }
      showToast(`Data, jadwal & KPI "${targetName}" berhasil diperbarui.`);
    },
    [commit, showToast]
  );

  const clockInEmployee = useCallback(
    (
      empId: string,
      status: AttendanceRecord['status'],
      note: string,
      actorName: string,
      actorRole: UserRole,
      options?: { pinVerified?: boolean; isOwnerOverride?: boolean }
    ): boolean => {
      const now = new Date();
      const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
        now.getDate()
      ).padStart(2, '0')}`;
      const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(
        now.getMinutes()
      ).padStart(2, '0')}`;

      let empName = empId;
      let finalStatus: AttendanceRecord['status'] = status;
      let errorMsg = '';
      let recorded = false;

      commit((prev) => {
        const emp = prev.employees.find((e) => e.id === empId);
        if (!emp) {
          errorMsg = 'Data pegawai tidak ditemukan.';
          return prev;
        }
        empName = emp.name;

        const isOwnerOverride = Boolean(options?.isOwnerOverride && actorRole === 'PEMILIK');
        if (!isOwnerOverride) {
          // PIN diperiksa di server (verifyStaffPin) oleh pemanggil; PIN tidak ada di browser.
          if (!options?.pinVerified) {
            errorMsg = `PIN salah untuk ${emp.name}. Absensi ditolak demi mencegah manipulasi.`;
            return prev;
          }
          if (status === 'Alpha') {
            errorMsg = 'Status Alpha hanya dapat dicatat oleh Pemilik.';
            return prev;
          }
        }

        const alreadyToday = (prev.attendances || []).find(
          (a) => a.employeeId === emp.id && a.date === dateStr
        );
        if (alreadyToday) {
          errorMsg = `${emp.name} sudah absen hari ini pukul ${alreadyToday.checkIn} (${alreadyToday.status}).`;
          return prev;
        }

        if ((status === 'Izin' || status === 'Sakit') && !note.trim()) {
          errorMsg = `Mohon isi alasan singkat di catatan untuk status ${status}.`;
          return prev;
        }

        let autoLateNote = '';
        if (status === 'Hadir' || status === 'Terlambat') {
          const shiftMatch = emp.shift.match(/(\d{2}):(\d{2})/);
          if (shiftMatch && !isOwnerOverride) {
            const startMins = Number(shiftMatch[1]) * 60 + Number(shiftMatch[2]);
            const nowMins = now.getHours() * 60 + now.getMinutes();
            const diffMins = nowMins - startMins;
            if (diffMins > 15) {
              finalStatus = 'Terlambat';
              autoLateNote = `Terlambat +${diffMins} mnt dari jadwal ${shiftMatch[1]}:${shiftMatch[2]}`;
            } else {
              finalStatus = 'Hadir';
            }
          }
        }

        const combinedNote = [autoLateNote, note.trim()].filter(Boolean).join(' · ') || undefined;
        const totalTasks = emp.jobDesk?.length || 0;
        const newAtt: AttendanceRecord = {
          id: `att_${Date.now()}`,
          employeeId: emp.id,
          employeeName: emp.name,
          roleLabel: emp.roleLabel,
          date: dateStr,
          checkIn: timeStr,
          status: finalStatus,
          note: combinedNote,
          tasksDone: 0,
          tasksTotal: totalTasks,
        };
        recorded = true;
        return {
          ...prev,
          attendances: [newAtt, ...(prev.attendances || [])],
          activityLogs: [
            {
              id: `act_${Date.now()}`,
              time: `Hari ini, ${timeStr}`,
              actor: actorName,
              role: actorRole,
              module: 'Pegawai & Absensi',
              action: `Absensi ${finalStatus} untuk ${emp.name} pukul ${timeStr} (${isOwnerOverride ? 'Input Pemilik' : 'Terverifikasi PIN'}).`,
            },
            ...prev.activityLogs,
          ],
        };
      });

      if (errorMsg) {
        showToast(errorMsg, 'warning');
        return false;
      }
      if (recorded) {
        showToast(`Absensi ${finalStatus} untuk "${empName}" tercatat pukul ${timeStr}.`, 'success');
      }
      return recorded;
    },
    [commit, showToast]
  );

  const clockOutEmployee = useCallback(
    (
      attendanceId: string,
      options?: { pinVerified?: boolean; isOwnerOverride?: boolean; actorName?: string; actorRole?: UserRole }
    ): boolean => {
      const now = new Date();
      const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(
        now.getMinutes()
      ).padStart(2, '0')}`;
      let errorMsg = '';
      let empName = '';
      let success = false;

      commit((prev) => {
        const targetAtt = (prev.attendances || []).find((a) => a.id === attendanceId);
        if (!targetAtt || targetAtt.checkOut) return prev;
        const emp = prev.employees.find((e) => e.id === targetAtt.employeeId);
        empName = targetAtt.employeeName;

        const isOwnerOverride = Boolean(options?.isOwnerOverride && options?.actorRole === 'PEMILIK');
        if (!isOwnerOverride && emp) {
          if (!options?.pinVerified) {
            errorMsg = `PIN salah untuk Check-Out ${emp.name}.`;
            return prev;
          }
        }

        success = true;
        return {
          ...prev,
          attendances: (prev.attendances || []).map((a) =>
            a.id === attendanceId ? { ...a, checkOut: timeStr } : a
          ),
          activityLogs: [
            {
              id: `act_${Date.now()}`,
              time: `Hari ini, ${timeStr}`,
              actor: options?.actorName || empName,
              role: options?.actorRole || 'KASIR',
              module: 'Pegawai & Absensi',
              action: `Check-Out ${empName} tercatat pukul ${timeStr}.`,
            },
            ...prev.activityLogs,
          ],
        };
      });

      if (errorMsg) {
        showToast(errorMsg, 'warning');
        return false;
      }
      if (success) {
        showToast(`Jam pulang ${empName} tercatat pukul ${timeStr}.`, 'success');
      }
      return success;
    },
    [commit, showToast]
  );

  const updateAttendanceTasks = useCallback(
    (attendanceId: string, tasksDone: number, tasksTotal: number) => {
      commit((prev) => ({
        ...prev,
        attendances: (prev.attendances || []).map((a) =>
          a.id === attendanceId ? { ...a, tasksDone, tasksTotal } : a
        ),
      }));
    },
    [commit]
  );

  const addReservation = useCallback(
    (
      booking: Omit<ReservationBooking, 'id' | 'createdAt'>,
      actorName: string,
      actorRole: UserRole
    ) => {
      const id = `RSV-${Date.now().toString().slice(-4)}`;
      commit((prev) => {
        const nextBooking: ReservationBooking = {
          ...booking,
          id,
          createdAt: new Date().toISOString(),
        };
        const dpLedger =
          booking.dpAmount > 0
            ? [
                {
                  id: nextSequentialId(prev.ledger, 'FIN', 302),
                  time: 'Hari ini, Baru saja',
                  createdAt: new Date().toISOString(),
                  period: 'today' as const,
                  category: booking.type === 'Catering / Paket Acara' ? 'DP Catering' : 'DP Reservasi Meja',
                  flowGroup: 'OPERASIONAL' as const,
                  desc: `DP ${booking.type} #${id} — ${booking.customerName} (${booking.eventName})`,
                  method: 'Transfer Bank',
                  type: 'INCOME' as const,
                  amount: booking.dpAmount,
                },
                ...prev.ledger,
              ]
            : prev.ledger;

        return {
          ...prev,
          reservations: [nextBooking, ...(prev.reservations || [])],
          ledger: dpLedger,
          activityLogs: [
            {
              id: `act_${Date.now()}`,
              time: 'Hari ini, Baru saja',
              actor: actorName,
              role: actorRole,
              module: 'Reservasi & Catering',
              action: `Booking #${id} (${booking.type}) untuk ${booking.eventName} (${booking.paxCount} pax) pada ${booking.eventDate}.`,
            },
            ...prev.activityLogs,
          ],
        };
      });
      showToast(`${booking.type} #${id} atas nama "${booking.customerName}" tersimpan.`, 'success');
      return id;
    },
    [commit, showToast]
  );

  const updateReservationStatus = useCallback(
    (
      reservationId: string,
      status: ReservationBooking['status'],
      actorName: string,
      actorRole: UserRole
    ) => {
      commit((prev) => ({
        ...prev,
        reservations: (prev.reservations || []).map((r) =>
          r.id === reservationId ? { ...r, status } : r
        ),
        activityLogs: [
          {
            id: `act_${Date.now()}`,
            time: 'Hari ini, Baru saja',
            actor: actorName,
            role: actorRole,
            module: 'Reservasi & Catering',
            action: `Status booking #${reservationId} diubah menjadi ${status}.`,
          },
          ...prev.activityLogs,
        ],
      }));
      showToast(`Status reservasi #${reservationId} → ${status}.`);
    },
    [commit, showToast]
  );

  const updateSettings = useCallback(
    (settings: AppState['settings']) => {
      commit((prev) => ({ ...prev, settings }));
      showToast('Pengaturan profil outlet & struk berhasil disimpan.');
    },
    [commit, showToast]
  );

  const registerCustomerAccount = useCallback(
    (params: {
      name: string;
      phone: string;
      segment: Customer['segment'];
      pin: string;
    }): { ok: true; customer: Customer } | { ok: false; error: string } => {
      const normalized = normalizePhone(params.phone);
      if (normalized.length < 9) {
        return { ok: false, error: 'Masukkan nomor HP / WhatsApp yang valid (minimal 9 digit).' };
      }
      if (!isValidCustomerPin(params.pin)) {
        return { ok: false, error: 'PIN harus tepat 4 angka.' };
      }
      if (hasDuplicatePhone(state.customers, normalized)) {
        return {
          ok: false,
          error:
            'Nomor HP ini sudah terdaftar! Silakan masuk lewat tab Masuk Akun (diskon pengguna baru 20% hanya 1x).',
        };
      }

      const phoneMasked = `${normalized.slice(0, 4)}-****-${normalized.slice(-4)}`;
      const newCustomer: Customer = {
        id: `cust_${Date.now()}`,
        name: params.name.trim(),
        username: uniqueUsername(state.customers, params.name),
        pin: params.pin.trim(),
        segment: params.segment,
        phoneMasked,
        phoneNormalized: normalized,
        visits: 0,
        totalSpent: 0,
        loyaltyPoints: 50,
        privacyConsent: true,
        lastVisit: 'Baru bergabung',
        isNewMember: true,
        welcomeDiscountUsed: false,
      };
      commit((prev) => ({
        ...prev,
        customers: [newCustomer, ...prev.customers],
        activityLogs: [
          {
            id: `act_${Date.now()}`,
            time: 'Hari ini, Baru saja',
            actor: newCustomer.name,
            role: 'PELANGGAN',
            module: 'Pelanggan & Loyalitas',
            action: `Pendaftaran akun pelanggan baru "${newCustomer.name}" (+50 poin & voucher Diskon 20%).`,
          },
          ...prev.activityLogs,
        ],
      }));
      showToast(
        `Selamat datang ${newCustomer.name}! Bonus 50 Poin & Diskon Member Baru 20% siap dipakai.`,
        'success'
      );
      return { ok: true, customer: newCustomer };
    },
    [commit, showToast, state.customers]
  );

  const addTable = useCallback(
    (table: Omit<DiningTable, 'id'>) => {
      commit((prev) => {
        const base = prev.tables && prev.tables.length > 0 ? prev.tables : DEFAULT_TABLES;
        return {
          ...prev,
          tables: [
            ...base,
            {
              ...table,
              id: `tbl_${Date.now()}`,
            },
          ],
        };
      });
      showToast(`Meja "${table.name}" (${table.code}) berhasil ditambahkan!`);
    },
    [commit, showToast]
  );

  const removeTable = useCallback(
    (tableId: string) => {
      commit((prev) => {
        const base = prev.tables && prev.tables.length > 0 ? prev.tables : DEFAULT_TABLES;
        return {
          ...prev,
          tables: base.filter((t) => t.id !== tableId),
        };
      });
      showToast('Meja dihapus dari daftar QR.');
    },
    [commit, showToast]
  );

  const resetData = useCallback(async () => {
    try {
      const fresh = await resetAppState();
      setState(fresh);
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(fresh));
      showToast('Database & simulasi Dapoer Katendjo di-reset ke kondisi awal.', 'success');
      return;
    } catch {
      // fallback local
    }
    const fresh = createInitialState();
    setState(fresh);
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(fresh));
    showToast('Data simulasi di-reset ke kondisi awal.', 'success');
  }, [showToast]);

  return {
    state,
    apiConnected,
    syncing,
    toast,
    showToast,
    submitOrder,
    reloadFromServer,
    appendOrderItems,
    adjustOpenBillItem,
    cancelOpenBill,
    settleOrderPayment,
    updateOrderStatus,
    toggleMenuAvailability,
    addMenu,
    cookToEtalase,
    wasteEtalase,
    updateMenuPrice,
    updateMenuRecipe,
    updateMenuImage,
    restockIngredient,
    recordOpnameWaste,
    addSupplier,
    paySupplierDebt,
    addLedgerEntry,
    addFixedAsset,
    toggleAssetMethod,
    togglePromo,
    addPromo,
    addShiftReconciliation,
    addEmployee,
    toggleEmployeeStatus,
    updateEmployee,
    clockInEmployee,
    clockOutEmployee,
    updateAttendanceTasks,
    registerCustomerAccount,
    addReservation,
    updateReservationStatus,
    addTable,
    removeTable,
    updateSettings,
    resetData,
  };
}
