import React, { useEffect, useMemo, useState } from 'react';
import {
  ChefHat,
  CreditCard,
  ExternalLink,
  FileSpreadsheet,
  Globe,
  Handshake,
  Landmark,
  LayoutDashboard,
  Menu,
  Package,
  Settings,
  Tag,
  Users,
  X,
} from 'lucide-react';
import { MobileCustomerApp } from './components/MobileCustomerApp';
import { ModuleDasbor } from './components/admin/ModuleDasbor';
import { ModuleLaporanKeuangan } from './components/admin/ModuleLaporanKeuangan';
import { ModuleMarketing } from './components/admin/ModuleMarketing';
import {
  ModuleKemitraan,
  ModulePegawai,
  ModulePengaturan,
  ModulePenjualanOnline,
} from './components/admin/ModuleOnlinePegawaiKemitraanPengaturan';
import { ModulePelangganSupplier } from './components/admin/ModulePelangganSupplier';
import { ModuleProdukInventori } from './components/admin/ModuleProdukInventori';
import { ModuleTransaksi } from './components/admin/ModuleTransaksi';
import { useKatendjoStore } from './hooks/useKatendjoStore';
import { getRemainingGram } from './lib/accounting';
import type { AdminModuleKey, UserRole } from './types';

interface NavItem {
  key: AdminModuleKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  allowedRoles: UserRole[];
  title: string;
  subtitle: string;
}

const ADMIN_MODULES: NavItem[] = [
  {
    key: 'dasbor',
    label: 'Dasbor',
    icon: LayoutDashboard,
    allowedRoles: ['PEMILIK', 'KASIR'],
    title: 'Dasbor',
    subtitle: 'Ringkasan penjualan, HPP bahan baku, laba bersih, dan antrean pesanan',
  },
  {
    key: 'produk_inventori',
    label: 'Produk & Inventori',
    icon: Package,
    allowedRoles: ['PEMILIK', 'DAPUR'],
    title: 'Produk & Inventori',
    subtitle: 'Katalog menu terpusat, stok bahan per gram, dan perhitungan HPP resep',
  },
  {
    key: 'marketing',
    label: 'Marketing',
    icon: Tag,
    allowedRoles: ['PEMILIK'],
    title: 'Marketing & Promo',
    subtitle: 'Voucher diskon pelajar/mahasiswa, promo paket nugas, dan poin loyalitas',
  },
  {
    key: 'pelanggan_supplier',
    label: 'Pelanggan & Supplier',
    icon: Users,
    allowedRoles: ['PEMILIK', 'KASIR'],
    title: 'Pelanggan & Supplier',
    subtitle: 'Riwayat pelanggan tetap, data pemasok, pembelian bahan, dan utang tempo',
  },
  {
    key: 'transaksi',
    label: 'Transaksi & POS',
    icon: CreditCard,
    allowedRoles: ['PEMILIK', 'KASIR', 'DAPUR'],
    title: 'Transaksi & Pembayaran',
    subtitle: 'Kasir POS walk-in, sinkronisasi order meja, antrean dapur, dan rekonsiliasi shift',
  },
  {
    key: 'laporan',
    label: 'Laporan & Pembukuan',
    icon: FileSpreadsheet,
    allowedRoles: ['PEMILIK'],
    title: 'Laporan & Pembukuan',
    subtitle: 'Buku kas, Laba Rugi, Arus Kas, Neraca, serta Aset Tetap & Penyusutan',
  },
  {
    key: 'penjualan_online',
    label: 'Penjualan Online',
    icon: Globe,
    allowedRoles: ['PEMILIK', 'KASIR'],
    title: 'Penjualan Online',
    subtitle: 'Etalase self-order meja, QR zona duduk, dan katalog tautan media sosial',
  },
  {
    key: 'pegawai',
    label: 'Pegawai',
    icon: ChefHat,
    allowedRoles: ['PEMILIK'],
    title: 'Pegawai & Hak Akses',
    subtitle: 'Manajemen staf, pembagian hak akses peran, jadwal shift, dan log aktivitas',
  },
  {
    key: 'kemitraan',
    label: 'Kemitraan & Dana',
    icon: Landmark,
    allowedRoles: ['PEMILIK'],
    title: 'Kemitraan & Pendanaan',
    subtitle: 'Ringkasan kelayakan usaha berbasis laporan keuangan untuk akses permodalan',
  },
  {
    key: 'pengaturan',
    label: 'Pengaturan',
    icon: Settings,
    allowedRoles: ['PEMILIK', 'KASIR', 'DAPUR'],
    title: 'Pengaturan & Bantuan',
    subtitle: 'Profil outlet, jam operasional, format struk, dan pesan cepat WhatsApp',
  },
];

function useIsMobileViewport() {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false
  );

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1023px)');
    const onChange = () => setIsMobile(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return isMobile;
}

export function App() {
  const store = useKatendjoStore();
  const { state, apiConnected, syncing, toast } = store;
  const isMobileViewport = useIsMobileViewport();

  const [forcedSurface, setForcedSurface] = useState<'auto' | 'order' | 'admin'>(() => {
    if (typeof window === 'undefined') return 'auto';
    const path = window.location.pathname.toLowerCase();
    const qView = new URLSearchParams(window.location.search).get('view');
    if (path.startsWith('/order') || qView === 'order') return 'order';
    if (path.startsWith('/admin') || qView === 'admin') return 'admin';
    return 'auto';
  });

  const [mobileTablePreset, setMobileTablePreset] = useState<string>(() => {
    if (typeof window === 'undefined') return 'Meja Lt. 2 (Area Nugas)';
    return new URLSearchParams(window.location.search).get('table') || 'Meja Lt. 2 (Area Nugas)';
  });

  const [activeRole, setActiveRole] = useState<UserRole>('PEMILIK');
  const [activeTab, setActiveTab] = useState<AdminModuleKey>('dasbor');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const showCustomerView =
    forcedSurface === 'order' || (forcedSurface === 'auto' && isMobileViewport);

  const activeActorName = useMemo(() => {
    const emp = state.employees.find((e) => e.role === activeRole);
    return emp ? emp.name : 'Arfiadjie Rayina';
  }, [state.employees, activeRole]);

  const handleRoleChange = (nextRole: UserRole) => {
    setActiveRole(nextRole);
    const currentNav = ADMIN_MODULES.find((m) => m.key === activeTab);
    if (currentNav && !currentNav.allowedRoles.includes(nextRole)) {
      const firstAllowed = ADMIN_MODULES.find((m) => m.allowedRoles.includes(nextRole));
      if (firstAllowed) setActiveTab(firstAllowed.key);
    }
    store.showToast(
      `Hak akses beralih ke ${
        nextRole === 'PEMILIK' ? 'Pemilik' : nextRole === 'KASIR' ? 'Kasir' : 'Staf Dapur'
      }`,
      '🔐'
    );
  };

  const pendingOrdersCount = state.orders.filter((o) => o.status !== 'Selesai').length;
  const lowStockCount = state.ingredients.filter((i) => getRemainingGram(i) <= i.minGram).length;
  const activeNavMeta = ADMIN_MODULES.find((m) => m.key === activeTab) || ADMIN_MODULES[0];

  if (showCustomerView) {
    return (
      <>
        <MobileCustomerApp
          state={state}
          selectedTablePreset={mobileTablePreset}
          onSubmitOrder={store.submitOrder}
          onOpenAdmin={() => setForcedSurface('admin')}
        />
        {toast && (
          <div className="fixed bottom-20 left-4 right-4 max-w-md mx-auto z-50 bg-stone-900 text-white px-4 py-3 rounded-xl shadow-xl border border-stone-700 text-xs font-medium">
            {toast.msg}
          </div>
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen flex bg-[#f6f3ee] text-stone-800">
      {/* Sidebar */}
      <aside className="no-print hidden lg:flex w-64 bg-stone-900 text-stone-200 p-4 flex-col justify-between shrink-0 sticky top-0 h-screen">
        <div className="space-y-5 overflow-y-auto no-scrollbar">
          <div className="flex items-center gap-3 px-2 pt-1">
            <img
              src="/logo-katendjo.jpg"
              alt="Logo Dapoer Katendjo"
              className="w-10 h-10 rounded-xl object-cover border border-amber-500/40 shrink-0 shadow-sm"
            />
            <div>
              <div className="font-bold text-sm text-white leading-tight">
                {state.settings.name}
              </div>
              <div className="text-[11px] text-amber-300/90 font-medium">
                {state.settings.tagline}
              </div>
            </div>
          </div>

          <nav className="space-y-1 text-xs font-medium">
            {ADMIN_MODULES.filter((mod) => mod.allowedRoles.includes(activeRole)).map((mod) => {
              const Icon = mod.icon;
              const isActive = activeTab === mod.key;
              return (
                <button
                  key={mod.key}
                  type="button"
                  onClick={() => setActiveTab(mod.key)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl transition ${
                    isActive
                      ? 'bg-amber-600 text-white font-semibold'
                      : 'text-stone-300 hover:bg-stone-800 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{mod.label}</span>
                  </span>
                  {mod.key === 'produk_inventori' && lowStockCount > 0 ? (
                    <span className="bg-red-500 text-white font-bold text-[10px] px-1.5 py-0.5 rounded-full">
                      {lowStockCount}
                    </span>
                  ) : mod.key === 'transaksi' && pendingOrdersCount > 0 ? (
                    <span className="bg-amber-400 text-stone-950 font-bold text-[10px] px-1.5 py-0.5 rounded-full">
                      {pendingOrdersCount}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="pt-4 border-t border-stone-800 space-y-2.5 text-[11px] text-stone-400 px-1">
          <a
            href="/?view=order"
            target="_blank"
            rel="noreferrer"
            className="w-full py-2 px-3 rounded-xl bg-stone-800 hover:bg-stone-700 text-amber-300 font-semibold text-xs flex items-center justify-center gap-1.5 transition"
          >
            <ExternalLink className="w-3.5 h-3.5" /> Etalase Pelanggan
          </a>
          <div className="flex items-center justify-between text-[10px]">
            <span>{state.settings.ownerName}</span>
            <span className={apiConnected ? 'text-emerald-400' : 'text-amber-400'}>
              ● {syncing ? 'Menyimpan...' : apiConnected ? 'Tersinkron' : 'Lokal'}
            </span>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer when staff opens Admin on small screen */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 lg:hidden flex">
          <div className="w-64 bg-stone-900 text-stone-200 p-4 flex flex-col justify-between h-full">
            <div className="space-y-4 overflow-y-auto">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <img
                    src="/logo-katendjo.jpg"
                    alt="Logo Dapoer Katendjo"
                    className="w-7 h-7 rounded-lg object-cover border border-amber-500/40"
                  />
                  <span className="font-bold text-sm text-white">{state.settings.name}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  className="text-stone-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <nav className="space-y-1 text-xs font-medium">
                {ADMIN_MODULES.filter((mod) => mod.allowedRoles.includes(activeRole)).map((mod) => {
                  const Icon = mod.icon;
                  const isActive = activeTab === mod.key;
                  return (
                    <button
                      key={mod.key}
                      type="button"
                      onClick={() => {
                        setActiveTab(mod.key);
                        setMobileDrawerOpen(false);
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl transition ${
                        isActive
                          ? 'bg-amber-600 text-white font-semibold'
                          : 'text-stone-300 hover:bg-stone-800'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{mod.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
            <button
              type="button"
              onClick={() => {
                setForcedSurface('order');
                setMobileDrawerOpen(false);
              }}
              className="w-full py-2 rounded-xl bg-amber-600 text-white font-bold text-xs"
            >
              Mode Pelanggan
            </button>
          </div>
          <div className="flex-1" onClick={() => setMobileDrawerOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="no-print sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-stone-200 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-stone-100 border border-stone-200 text-stone-700"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div>
              <h1 className="font-bold text-base sm:text-lg text-stone-900 leading-tight">
                {activeNavMeta.title}
              </h1>
              <p className="text-xs text-stone-500 hidden sm:block">{activeNavMeta.subtitle}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 bg-amber-50 px-3 py-1.5 rounded-xl border border-amber-200 text-xs">
              <Handshake className="w-3.5 h-3.5 text-amber-800" />
              <select
                value={activeRole}
                onChange={(e) => handleRoleChange(e.target.value as UserRole)}
                className="bg-transparent font-bold text-amber-900 focus:outline-none cursor-pointer"
              >
                <option value="PEMILIK">
                  {state.employees.find((e) => e.role === 'PEMILIK')?.name || 'Pemilik'}
                </option>
                <option value="KASIR">Kasir</option>
                <option value="DAPUR">Staf Dapur</option>
              </select>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto space-y-5">
          {activeTab === 'dasbor' && (
            <ModuleDasbor
              state={state}
              role={activeRole}
              onNavigate={setActiveTab}
              onUpdateOrderStatus={(id, st) =>
                store.updateOrderStatus(id, st, activeActorName, activeRole)
              }
            />
          )}

          {activeTab === 'produk_inventori' && (
            <ModuleProdukInventori
              state={state}
              onToggleMenu={(id) =>
                store.toggleMenuAvailability(id, activeActorName, activeRole)
              }
              onAddMenu={(d) => store.addMenu(d, activeActorName, activeRole)}
              onUpdatePrice={(id, p) =>
                store.updateMenuPrice(id, p, activeActorName, activeRole)
              }
              onRestock={(p) => store.restockIngredient(p, activeActorName, activeRole)}
              onOpnameWaste={(p) =>
                store.recordOpnameWaste(p, activeActorName, activeRole)
              }
              onCookEtalase={(menuId, batchQty) =>
                store.cookToEtalase(menuId, batchQty, activeActorName, activeRole)
              }
              onWasteEtalase={(menuId, wasteQty, reason) =>
                store.wasteEtalase(menuId, wasteQty, reason, activeActorName, activeRole)
              }
            />
          )}

          {activeTab === 'marketing' && (
            <ModuleMarketing
              state={state}
              onTogglePromo={store.togglePromo}
              onAddPromo={store.addPromo}
            />
          )}

          {activeTab === 'pelanggan_supplier' && (
            <ModulePelangganSupplier
              state={state}
              onPayDebt={(supId, amt, method) =>
                store.paySupplierDebt(supId, amt, method, activeActorName, activeRole)
              }
            />
          )}

          {activeTab === 'transaksi' && (
            <ModuleTransaksi
              state={state}
              role={activeRole}
              actorName={activeActorName}
              onUpdateOrderStatus={(id, st) =>
                store.updateOrderStatus(id, st, activeActorName, activeRole)
              }
              onSubmitPosOrder={store.submitOrder}
              onAddShiftReconciliation={store.addShiftReconciliation}
            />
          )}

          {activeTab === 'laporan' && (
            <ModuleLaporanKeuangan
              state={state}
              onAddLedgerEntry={(e) =>
                store.addLedgerEntry(e, activeActorName, activeRole)
              }
              onAddFixedAsset={(d) =>
                store.addFixedAsset(d, activeActorName, activeRole)
              }
              onToggleAssetMethod={store.toggleAssetMethod}
            />
          )}

          {activeTab === 'penjualan_online' && (
            <ModulePenjualanOnline
              state={state}
              onSelectTableAndOpenMobile={(tableLabel) => {
                setMobileTablePreset(tableLabel);
                setForcedSurface('order');
                store.showToast(`Etalase pemesanan dibuka untuk "${tableLabel}"`);
              }}
            />
          )}

          {activeTab === 'pegawai' && (
            <ModulePegawai
              state={state}
              activeRole={activeRole}
              onSwitchRole={handleRoleChange}
              onAddEmployee={store.addEmployee}
              onToggleEmployeeStatus={store.toggleEmployeeStatus}
            />
          )}

          {activeTab === 'kemitraan' && <ModuleKemitraan state={state} />}

          {activeTab === 'pengaturan' && (
            <ModulePengaturan
              state={state}
              onSaveSettings={store.updateSettings}
              onResetDemo={store.resetData}
            />
          )}
        </main>
      </div>

      {toast && (
        <div className="no-print fixed bottom-5 right-5 z-50 bg-stone-900 text-white px-4 py-3 rounded-xl shadow-xl border border-stone-700 text-xs font-medium">
          {toast.msg}
        </div>
      )}
    </div>
  );
}

export default App;
