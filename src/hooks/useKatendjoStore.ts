import { useCallback, useEffect, useRef, useState } from 'react';
import { createInitialState } from '../data/seed';
import { DEFAULT_TABLES } from '../lib/tables';
import {
  extractApiError,
  fetchAppState,
  resetAppState,
  saveAppState,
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
  MenuItem,
  OrderStatus,
  PromoVoucher,
  UserRole,
} from '../types';

const LOCAL_STORAGE_KEY = 'dapoer_katendjo_state_v1';

export function useKatendjoStore() {
  const [state, setState] = useState<AppState>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (saved) return JSON.parse(saved) as AppState;
    } catch {
      // ignore
    }
    return createInitialState();
  });

  const [apiConnected, setApiConnected] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [toast, setToast] = useState<{ msg: string; icon: string } | null>(null);
  const toastTimer = useRef<number | null>(null);
  const isHydrated = useRef(false);
  const isWriting = useRef(false);

  const showToast = useCallback((msg: string, icon = '✅') => {
    setToast({ msg, icon });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3600);
  }, []);

  // Load initial state & keep Admin <-> Customer tabs synchronized via Axios /api/v1/state
  useEffect(() => {
    let active = true;
    const pullFromServer = async () => {
      if (isWriting.current) return;
      try {
        const serverState = await fetchAppState();
        if (active && !isWriting.current && serverState && Array.isArray(serverState.menus)) {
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

    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  const persistState = useCallback(async (nextState: AppState) => {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(nextState));
    isWriting.current = true;
    setSyncing(true);
    try {
      await saveAppState(nextState);
      setApiConnected(true);
    } catch (err) {
      setApiConnected(false);
      showToast(extractApiError(err, 'Gagal menyimpan perubahan ke server.'), '⚠️');
    } finally {
      isWriting.current = false;
      setSyncing(false);
    }
  }, [showToast]);

  const commit = useCallback(
    (updater: (prev: AppState) => AppState) => {
      setState((prev) => {
        const next = updater(prev);
        if (isHydrated.current) {
          void persistState(next);
        } else {
          localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
        }
        return next;
      });
    },
    [persistState]
  );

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
      actorRole: UserRole;
      privacyConsent?: boolean;
      customerId?: string;
      pointsToRedeem?: number;
      useWelcomeDiscount?: boolean;
    }) => {
      const itemsList = Object.entries(params.cart).filter(([, qty]) => qty > 0);
      if (itemsList.length === 0) {
        showToast('Pilih minimal 1 menu terlebih dahulu!', '⚠️');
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

        const cleanCustomerName = params.customerName.trim() || 'Pelanggan Dapoer Katendjo';
        const existingCust = prev.customers.find(
          (c) =>
            (params.customerId && c.id === params.customerId) ||
            c.name.toLowerCase() === cleanCustomerName.toLowerCase()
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

        const nextOrderNum = 105 + prev.orders.length;
        const orderId = `ORD-${nextOrderNum}`;
        createdOrderId = orderId;
        totalGramsUsed = totalGrams;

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

        // Customer loyalty update (respect privacy flag: don't store sensitive details)
        const earnedPoints = Math.floor(finalTotal / 1000);
        const updatedCustomers = existingCust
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
          : params.privacyConsent !== false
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
          discount,
          total: finalTotal,
          promoCode: promo ? promo.code : 'NONE',
          payment: params.payment,
          status: (params.channel === 'POS Walk-in' ? 'Diproses' : 'Baru') as OrderStatus,
          notes: params.notes.trim(),
        };

        const newLedger = {
          id: `FIN-${302 + prev.ledger.length}`,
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
          role: params.actorRole,
          module: params.channel === 'POS Walk-in' ? 'Transaksi & Pembayaran' : 'Penjualan Online',
          action: `Transaksi #${orderId} (${formatRupiah(finalTotal)}) memotong ${totalGrams}g stok dapur.`,
        };

        return {
          ...prev,
          menus: updatedMenus,
          ingredients: updatedIngredients,
          etalase: updatedEtalase,
          promos: updatedPromos,
          customers: updatedCustomers,
          orders: [newOrder, ...prev.orders],
          ledger: [newLedger, ...prev.ledger],
          stockLogs: [newStockLog, ...prev.stockLogs],
          activityLogs: [newActivity, ...prev.activityLogs],
        };
      });

      if (orderShortageMsg) {
        showToast(orderShortageMsg, '⚠️');
        return null;
      }
      if (createdOrderId) {
        showToast(
          `Pesanan #${createdOrderId} tersimpan! Stok terpotong ${totalGramsUsed}g & Laba Rugi/Neraca diperbarui.`,
          '🎉'
        );
      }
      return createdOrderId;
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
        showToast(shortageError, '⚠️');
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
        showToast(`${actualWaste} porsi sisa "${targetName}" dicatat ke Beban Waste.`, '⚠️');
      } else {
        showToast('Tidak ada porsi tersisa di Etalase untuk menu ini.', '⚠️');
      }
    },
    [commit, showToast]
  );

  const updateMenuPrice = useCallback(
    (menuId: string, newPrice: number, actorName: string, actorRole: UserRole) => {
      commit((prev) => ({
        ...prev,
        menus: prev.menus.map((m) => (m.id === menuId ? { ...m, price: newPrice } : m)),
        activityLogs: [
          {
            id: `act_${Date.now()}`,
            time: 'Hari ini, Baru saja',
            actor: actorName,
            role: actorRole,
            module: 'Produk & Inventori',
            action: `Memperbarui harga menu ID ${menuId} menjadi ${formatRupiah(newPrice)}.`,
          },
          ...prev.activityLogs,
        ],
      }));
      showToast(`Harga menu berhasil diperbarui ke ${formatRupiah(newPrice)}.`);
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
        payMethod: 'Tunai / Kas' | 'Transfer Bank' | 'Utang Supplier (Tempo)';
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
                id: `FIN-${310 + prev.ledger.length}`,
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
        showToast(`Stok ${ingName || 'bahan'} sudah 0, tidak bisa dikurangi lagi.`, '⚠️');
      } else {
        showToast('Koreksi stok opname dicatat ke HPP & mengurangi nilai persediaan.', '🔍');
      }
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
              id: `FIN-${315 + prev.ledger.length}`,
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
            id: `FIN-${320 + prev.ledger.length}`,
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
                id: `FIN-${325 + prev.ledger.length}`,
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
      commit((prev) => ({
        ...prev,
        employees: [
          ...prev.employees,
          { ...emp, id: `emp_${prev.employees.length + 1}` },
        ],
      }));
      showToast(`Staf "${emp.name}" (${emp.roleLabel}) berhasil ditambahkan.`);
    },
    [commit, showToast]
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
    (empId: string, patch: Partial<Employee>) => {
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
      actorRole: UserRole
    ) => {
      const now = new Date();
      const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
        now.getDate()
      ).padStart(2, '0')}`;
      const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(
        now.getMinutes()
      ).padStart(2, '0')}`;
      let empName = empId;
      commit((prev) => {
        const emp = prev.employees.find((e) => e.id === empId);
        if (!emp) return prev;
        empName = emp.name;
        const totalTasks = emp.jobDesk?.length || 0;
        const newAtt: AttendanceRecord = {
          id: `att_${Date.now()}`,
          employeeId: emp.id,
          employeeName: emp.name,
          roleLabel: emp.roleLabel,
          date: dateStr,
          checkIn: timeStr,
          status,
          note: note.trim() || undefined,
          tasksDone: 0,
          tasksTotal: totalTasks,
        };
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
              action: `Absensi ${status} dicatat untuk ${emp.name} (${emp.roleLabel}) pukul ${timeStr}.`,
            },
            ...prev.activityLogs,
          ],
        };
      });
      showToast(`Absensi ${status} untuk "${empName}" tercatat pukul ${timeStr}.`);
    },
    [commit, showToast]
  );

  const clockOutEmployee = useCallback(
    (attendanceId: string) => {
      const now = new Date();
      const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(
        now.getMinutes()
      ).padStart(2, '0')}`;
      commit((prev) => ({
        ...prev,
        attendances: (prev.attendances || []).map((a) =>
          a.id === attendanceId ? { ...a, checkOut: timeStr } : a
        ),
      }));
      showToast(`Jam pulang (Check-Out) tercatat pukul ${timeStr}.`);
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
      const normalized = params.phone.replace(/\D/g, '');
      if (normalized.length < 9) {
        return { ok: false, error: 'Masukkan nomor HP / WhatsApp yang valid (minimal 9 digit).' };
      }
      const duplicate = state.customers.find(
        (c) =>
          (c.phoneNormalized && c.phoneNormalized === normalized) ||
          c.name.toLowerCase() === params.name.trim().toLowerCase()
      );
      if (duplicate) {
        return {
          ok: false,
          error:
            'Nomor HP atau nama ini sudah terdaftar! Silakan masuk lewat tab Masuk Akun (diskon pengguna baru 20% hanya 1x).',
        };
      }

      const phoneMasked = `${normalized.slice(0, 4)}-****-${normalized.slice(-4)}`;
      const newCustomer: Customer = {
        id: `cust_${Date.now()}`,
        name: params.name.trim(),
        username: params.name.trim().toLowerCase().replace(/\s+/g, '.'),
        pin: params.pin.trim() || '1234',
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
            role: 'PEMILIK',
            module: 'Pelanggan & Loyalitas',
            action: `Pendaftaran akun pelanggan baru "${newCustomer.name}" (+50 poin & voucher Diskon 20%).`,
          },
          ...prev.activityLogs,
        ],
      }));
      showToast(
        `Selamat datang ${newCustomer.name}! Bonus 50 Poin & Diskon Member Baru 20% siap dipakai.`,
        '🎉'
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
      showToast('Database & simulasi Dapoer Katendjo di-reset ke kondisi awal.', '🔄');
      return;
    } catch {
      // fallback local
    }
    const fresh = createInitialState();
    setState(fresh);
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(fresh));
    showToast('Data simulasi di-reset ke kondisi awal.', '🔄');
  }, [showToast]);

  return {
    state,
    apiConnected,
    syncing,
    toast,
    showToast,
    submitOrder,
    updateOrderStatus,
    toggleMenuAvailability,
    addMenu,
    cookToEtalase,
    wasteEtalase,
    updateMenuPrice,
    updateMenuImage,
    restockIngredient,
    recordOpnameWaste,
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
    addTable,
    removeTable,
    updateSettings,
    resetData,
  };
}
