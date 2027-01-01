import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Award,
  BookOpen,
  BookText,
  CalendarDays,
  ChefHat,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  Coffee,
  CreditCard,
  ExternalLink,
  FileSpreadsheet,
  Globe,
  Handshake,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  Monitor,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Tag,
  Truck,
  UserCheck,
  Users,
  Utensils,
  Wallet,
  X,
} from 'lucide-react';
import { MobileCustomerApp } from './components/MobileCustomerApp';
import { StaffLoginPage } from './components/StaffLoginPage';
import { ToastViewport } from './components/ui/Toast';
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
import { AUTH_EXPIRED_EVENT, getAuthToken, logoutStaff } from './lib/apiClient';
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

const MODULE_PATHS: Record<AdminModuleKey, string> = {
  dasbor: '/admin/dasbor',
  produk_inventori: '/admin/produk',
  marketing: '/admin/marketing',
  pelanggan_supplier: '/admin/pelanggan-supplier',
  transaksi: '/admin/pos',
  laporan: '/admin/laporan',
  penjualan_online: '/admin/penjualan-online',
  pegawai: '/admin/pegawai',
  kemitraan: '/admin/kemitraan',
  pengaturan: '/admin/pengaturan',
};

function resolveTabFromPath(pathname: string): AdminModuleKey | null {
  const p = pathname.toLowerCase().replace(/\/+$/, '');
  if (p === '/pos' || p === '/admin/pos' || p === '/admin/transaksi') return 'transaksi';
  if (p === '/admin/dasbor') return 'dasbor';
  if (p === '/admin/produk') return 'produk_inventori';
  if (p === '/admin/marketing') return 'marketing';
  if (p === '/admin/pelanggan-supplier') return 'pelanggan_supplier';
  if (p === '/admin/laporan') return 'laporan';
  if (p === '/admin/penjualan-online') return 'penjualan_online';
  if (p === '/admin/pegawai') return 'pegawai';
  if (p === '/admin/kemitraan') return 'kemitraan';
  if (p === '/admin/pengaturan') return 'pengaturan';
  return null;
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
    allowedRoles: ['PEMILIK', 'KASIR', 'DAPUR', 'WAITERS'],
    title: 'Transaksi & Antrean',
    subtitle: 'Kasir POS walk-in, sinkronisasi order meja, antrean dapur & antar pesanan',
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
    allowedRoles: ['PEMILIK', 'KASIR', 'DAPUR', 'WAITERS'],
    title: 'Jadwal, Absensi & Job Desk',
    subtitle: 'Jadwal shift, absensi harian, checklist tugas, KPI & manajemen akun staf',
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

const STAFF_SESSION_KEY = 'dapoer_katendjo_staff_session_v1';

function loadStaffSession(): {
  authenticated: boolean;
  role: UserRole;
  employeeId: string;
  activeTab: AdminModuleKey;
} | null {
  try {
    const raw = localStorage.getItem(STAFF_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.authenticated) return parsed;
  } catch {
    // ignore invalid storage
  }
  return null;
}

export function App() {
  const store = useKatendjoStore();
  const { state, apiConnected, syncing, toast } = store;
  useIsMobileViewport();

  const [forcedSurface, setForcedSurface] = useState<'order' | 'login' | 'admin'>(() => {
    if (typeof window === 'undefined') return 'order';
    const path = window.location.pathname.toLowerCase();
    const qView = new URLSearchParams(window.location.search).get('view');
    if (path.startsWith('/login')) return 'login';
    if (path.startsWith('/admin') || qView === 'admin') return 'admin';
    return 'order';
  });

  // Masuk hanya sah bila server pernah memberi token (login diperiksa di server, bukan di browser).
  const [isStaffAuthenticated, setIsStaffAuthenticated] = useState<boolean>(
    () => Boolean(loadStaffSession()?.authenticated) && Boolean(getAuthToken())
  );

  const navigateSurface = (surface: 'order' | 'login' | 'admin') => {
    setForcedSurface(surface);
    if (typeof window !== 'undefined') {
      const nextUrl =
        surface === 'login' ? '/login' : surface === 'admin' ? '/admin' : '/';
      window.history.pushState({}, '', nextUrl);
    }
  };

  useEffect(() => {
    const onExpired = () => {
      setIsStaffAuthenticated(false);
      setForcedSurface('login');
      window.history.pushState({}, '', '/login');
      store.showToast('Sesi login berakhir. Silakan masuk lagi.', 'warning');
    };
    window.addEventListener(AUTH_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, onExpired);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onPop = () => {
      const path = window.location.pathname.toLowerCase();
      const qView = new URLSearchParams(window.location.search).get('view');
      const matchedTab = resolveTabFromPath(path);
      if (path.startsWith('/login')) setForcedSurface('login');
      else if (path.startsWith('/admin') || path === '/pos' || qView === 'admin') {
        setForcedSurface('admin');
        if (matchedTab) setActiveTab(matchedTab);
      } else {
        setForcedSurface('order');
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const [mobileTablePreset, setMobileTablePreset] = useState<string>(() => {
    // Kosong = MobileCustomerApp memakai meja pertama dari daftar meja yang berlaku.
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('table') || '';
  });

  const [activeRole, setActiveRole] = useState<UserRole>(
    () => loadStaffSession()?.role || 'PEMILIK'
  );
  const [activeEmployeeId, setActiveEmployeeId] = useState<string>(
    () => loadStaffSession()?.employeeId || 'emp_1'
  );
  const [activeTab, setActiveTab] = useState<AdminModuleKey>(
    () => resolveTabFromPath(typeof window !== 'undefined' ? window.location.pathname : '') || loadStaffSession()?.activeTab || 'dasbor'
  );

  const navigateAdminTab = (nextTab: AdminModuleKey) => {
    setActiveTab(nextTab);
    const targetPath = MODULE_PATHS[nextTab] || '/admin';
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
  };
  const [produkSubTab, setProdukSubTab] = useState<
    'stok_kafe' | 'stok_resto' | 'katalog' | 'resep' | 'mutasi'
  >('stok_kafe');
  const [pelangganSubTab, setPelangganSubTab] = useState<'pelanggan' | 'supplier'>('pelanggan');
  const [transaksiSubTab, setTransaksiSubTab] = useState<
    'antrean' | 'pos' | 'pengeluaran' | 'shift' | 'reservasi'
  >('pos');
  const [laporanSubTab, setLaporanSubTab] = useState<
    'laba_neraca' | 'arus_kas' | 'buku_kas' | 'aset'
  >('laba_neraca');
  const [pegawaiSubTab, setPegawaiSubTab] = useState<
    'accounts' | 'attendance' | 'jobdesk' | 'kpi'
  >('accounts');
  const [expandedMenu, setExpandedMenu] = useState<AdminModuleKey | null>(
    () => loadStaffSession()?.activeTab || 'dasbor'
  );
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [sidebarHidden, setSidebarHidden] = useState(false);

  useEffect(() => {
    try {
      if (isStaffAuthenticated) {
        localStorage.setItem(
          STAFF_SESSION_KEY,
          JSON.stringify({
            authenticated: true,
            role: activeRole,
            employeeId: activeEmployeeId,
            activeTab,
          })
        );
      } else {
        localStorage.removeItem(STAFF_SESSION_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, [isStaffAuthenticated, activeRole, activeEmployeeId, activeTab]);

  const activeActorName = useMemo(() => {
    const byId = state.employees.find((e) => e.id === activeEmployeeId);
    if (byId) return byId.name;
    const emp = state.employees.find((e) => e.role === activeRole);
    return emp ? emp.name : 'Arfiadjie Rayina';
  }, [state.employees, activeEmployeeId, activeRole]);

  const handleRoleChange = (nextRole: UserRole) => {
    setActiveRole(nextRole);
    const matched = state.employees.find((e) => e.role === nextRole);
    if (matched) setActiveEmployeeId(matched.id);
    const currentNav = ADMIN_MODULES.find((m) => m.key === activeTab);
    if (currentNav && !currentNav.allowedRoles.includes(nextRole)) {
      const firstAllowed = ADMIN_MODULES.find((m) => m.allowedRoles.includes(nextRole));
      if (firstAllowed) setActiveTab(firstAllowed.key);
    }
    store.showToast(
      `Hak akses beralih ke ${
        nextRole === 'PEMILIK'
          ? 'Pemilik'
          : nextRole === 'KASIR'
          ? 'Kasir'
          : nextRole === 'WAITERS'
          ? 'Waiters'
          : 'Staf Dapur'
      }`,
      'info'
    );
  };

  const handleSwitchEmployeeAccount = (emp: { id: string; name: string; role: UserRole; roleLabel: string }) => {
    setActiveEmployeeId(emp.id);
    setActiveRole(emp.role);
    const currentNav = ADMIN_MODULES.find((m) => m.key === activeTab);
    if (currentNav && !currentNav.allowedRoles.includes(emp.role)) {
      const firstAllowed = ADMIN_MODULES.find((m) => m.allowedRoles.includes(emp.role));
      if (firstAllowed) setActiveTab(firstAllowed.key);
    }
    store.showToast(`Masuk sebagai akun ${emp.name} (${emp.roleLabel})`, 'info');
  };

  // Kasir POS, pengeluaran, dan rekonsiliasi shift hanya untuk Pemilik/Kasir; peran lain membuka Antrean.
  const canUseCashier = activeRole === 'PEMILIK' || activeRole === 'KASIR';
  const shownTransaksiSubTab =
    !canUseCashier && ['pos', 'pengeluaran', 'shift'].includes(transaksiSubTab) ? 'antrean' : transaksiSubTab;
  const pendingOrdersCount = state.orders.filter((o) => o.status !== 'Selesai').length;
  const lowStockCount = state.ingredients.filter((i) => getRemainingGram(i) <= i.minGram).length;
  const activeNavMeta = ADMIN_MODULES.find((m) => m.key === activeTab) || ADMIN_MODULES[0];

  if (forcedSurface === 'order') {
    return (
      <MobileCustomerApp
        state={state}
        selectedTablePreset={mobileTablePreset}
        onSubmitOrder={store.submitOrder}
        onRegisterCustomer={store.registerCustomerAccount}
        onOpenAdmin={() => navigateSurface(isStaffAuthenticated ? 'admin' : 'login')}
      />
    );
  }

  if (forcedSurface === 'login' || !isStaffAuthenticated) {
    return (
      <>
        <StaffLoginPage
          state={state}
          onLoginSuccess={async (emp) => {
            // Ambil data lengkap staf dulu sebelum halaman admin tampil.
            await store.reloadFromServer();
            setIsStaffAuthenticated(true);
            handleSwitchEmployeeAccount(emp);
            navigateSurface('admin');
          }}
          onBackToCatalog={() => navigateSurface('order')}
        />
        <ToastViewport toast={toast} />
      </>
    );
  }

  const activeRsvCount = (state.reservations || []).filter(
    (r) => r.status !== 'Selesai' && r.status !== 'Batal'
  ).length;

  const getSubMenusForModule = (
    key: AdminModuleKey
  ): Array<{
    id: string;
    label: string;
    icon: typeof ClipboardList;
    active: boolean;
    badge?: number;
    onSelect: () => void;
  }> => {
    if (key === 'produk_inventori') {
      return [
        {
          id: 'stok_kafe',
          label: 'Stok Kafe (Bahan Baku)',
          icon: Coffee,
          active: activeTab === 'produk_inventori' && produkSubTab === 'stok_kafe',
          onSelect: () => {
            setActiveTab('produk_inventori');
            setProdukSubTab('stok_kafe');
          },
        },
        {
          id: 'stok_resto',
          label: 'Stok Resto & Etalase',
          icon: ChefHat,
          active: activeTab === 'produk_inventori' && produkSubTab === 'stok_resto',
          onSelect: () => {
            setActiveTab('produk_inventori');
            setProdukSubTab('stok_resto');
          },
        },
        {
          id: 'katalog',
          label: 'Katalog Menu',
          icon: Utensils,
          active: activeTab === 'produk_inventori' && produkSubTab === 'katalog',
          onSelect: () => {
            setActiveTab('produk_inventori');
            setProdukSubTab('katalog');
          },
        },
        {
          id: 'resep',
          label: 'Resep & HPP',
          icon: BookOpen,
          active: activeTab === 'produk_inventori' && produkSubTab === 'resep',
          onSelect: () => {
            setActiveTab('produk_inventori');
            setProdukSubTab('resep');
          },
        },
        {
          id: 'mutasi',
          label: 'Riwayat Mutasi',
          icon: ClipboardCheck,
          active: activeTab === 'produk_inventori' && produkSubTab === 'mutasi',
          onSelect: () => {
            setActiveTab('produk_inventori');
            setProdukSubTab('mutasi');
          },
        },
      ];
    }
    if (key === 'pelanggan_supplier') {
      return [
        {
          id: 'pelanggan',
          label: 'Pelanggan Tetap',
          icon: Users,
          badge: state.customers.length,
          active: activeTab === 'pelanggan_supplier' && pelangganSubTab === 'pelanggan',
          onSelect: () => {
            setActiveTab('pelanggan_supplier');
            setPelangganSubTab('pelanggan');
          },
        },
        {
          id: 'supplier',
          label: 'Supplier & Pembelian',
          icon: Truck,
          badge: state.suppliers.length,
          active: activeTab === 'pelanggan_supplier' && pelangganSubTab === 'supplier',
          onSelect: () => {
            setActiveTab('pelanggan_supplier');
            setPelangganSubTab('supplier');
          },
        },
      ];
    }
    if (key === 'transaksi') {
      return [
        {
          id: 'antrean',
          label: 'Antrean Pesanan',
          icon: ClipboardList,
          badge: pendingOrdersCount,
          active: activeTab === 'transaksi' && shownTransaksiSubTab === 'antrean',
          onSelect: () => {
            setActiveTab('transaksi');
            setTransaksiSubTab('antrean');
          },
        },
        ...(activeRole === 'PEMILIK' || activeRole === 'KASIR'
          ? [
              {
                id: 'pos',
                label: 'Kasir POS',
                icon: Monitor,
                active: activeTab === 'transaksi' && transaksiSubTab === 'pos',
                onSelect: () => {
                  setActiveTab('transaksi');
                  setTransaksiSubTab('pos');
                },
              },
              {
                id: 'pengeluaran',
                label: 'Pengeluaran Kasir',
                icon: Wallet,
                active: activeTab === 'transaksi' && transaksiSubTab === 'pengeluaran',
                onSelect: () => {
                  setActiveTab('transaksi');
                  setTransaksiSubTab('pengeluaran');
                },
              },
              {
                id: 'shift',
                label: 'Rekonsiliasi Shift',
                icon: CreditCard,
                active: activeTab === 'transaksi' && transaksiSubTab === 'shift',
                onSelect: () => {
                  setActiveTab('transaksi');
                  setTransaksiSubTab('shift');
                },
              },
            ]
          : []),
        {
          id: 'reservasi',
          label: 'Reservasi & Catering',
          icon: CalendarDays,
          badge: activeRsvCount,
          active: activeTab === 'transaksi' && transaksiSubTab === 'reservasi',
          onSelect: () => {
            setActiveTab('transaksi');
            setTransaksiSubTab('reservasi');
          },
        },
      ];
    }
    if (key === 'laporan') {
      return [
        {
          id: 'laba_neraca',
          label: 'Laba Rugi & Neraca',
          icon: FileSpreadsheet,
          active: activeTab === 'laporan' && laporanSubTab === 'laba_neraca',
          onSelect: () => {
            setActiveTab('laporan');
            setLaporanSubTab('laba_neraca');
          },
        },
        {
          id: 'arus_kas',
          label: 'Arus Kas',
          icon: ArrowLeftRight,
          active: activeTab === 'laporan' && laporanSubTab === 'arus_kas',
          onSelect: () => {
            setActiveTab('laporan');
            setLaporanSubTab('arus_kas');
          },
        },
        {
          id: 'buku_kas',
          label: 'Buku Kas',
          icon: BookText,
          active: activeTab === 'laporan' && laporanSubTab === 'buku_kas',
          onSelect: () => {
            setActiveTab('laporan');
            setLaporanSubTab('buku_kas');
          },
        },
        {
          id: 'aset',
          label: 'Aset & Penyusutan',
          icon: Landmark,
          active: activeTab === 'laporan' && laporanSubTab === 'aset',
          onSelect: () => {
            setActiveTab('laporan');
            setLaporanSubTab('aset');
          },
        },
      ];
    }
    if (key === 'pegawai') {
      return [
        {
          id: 'accounts',
          label: 'Akun, Jadwal & Shift',
          icon: Users,
          active: activeTab === 'pegawai' && pegawaiSubTab === 'accounts',
          onSelect: () => {
            setActiveTab('pegawai');
            setPegawaiSubTab('accounts');
          },
        },
        {
          id: 'attendance',
          label: 'Absensi Harian',
          icon: UserCheck,
          active: activeTab === 'pegawai' && pegawaiSubTab === 'attendance',
          onSelect: () => {
            setActiveTab('pegawai');
            setPegawaiSubTab('attendance');
          },
        },
        {
          id: 'jobdesk',
          label: 'Job Desk & Tugas',
          icon: ClipboardList,
          active: activeTab === 'pegawai' && pegawaiSubTab === 'jobdesk',
          onSelect: () => {
            setActiveTab('pegawai');
            setPegawaiSubTab('jobdesk');
          },
        },
        {
          id: 'kpi',
          label: 'KPI Karyawan',
          icon: Award,
          active: activeTab === 'pegawai' && pegawaiSubTab === 'kpi',
          onSelect: () => {
            setActiveTab('pegawai');
            setPegawaiSubTab('kpi');
          },
        },
      ];
    }
    return [];
  };

  return (
    <div className="min-h-screen flex bg-[#F4F7F6] text-slate-800">
      {/* Sidebar (dapat disembunyikan agar tampilan lega di zoom 150%) */}
      {!sidebarHidden && (
        <aside className="no-print hidden lg:flex w-60 bg-gradient-to-b from-[#0C4A33] via-[#093C29] to-[#062E1F] text-emerald-50 p-4 flex-col justify-between shrink-0 sticky top-0 h-screen shadow-xl">
        <div className="space-y-6 overflow-y-auto no-scrollbar">
          <div className="flex items-center gap-3 px-2 pt-1">
            <img
              src="/logo-dapoer-katendjo.png"
              alt="Logo Dapoer Katendjo"
              className="w-10 h-10 rounded-xl object-cover border border-emerald-400/50 shrink-0 shadow-sm"
            />
            <div>
              <div className="font-bold text-sm text-white leading-tight">
                {state.settings.name}
              </div>
              <div className="text-[11px] text-emerald-200/80 font-medium">
                {state.settings.tagline}
              </div>
            </div>
          </div>

          <nav className="space-y-1 text-xs font-medium">
            {ADMIN_MODULES.filter((mod) => mod.allowedRoles.includes(activeRole)).map((mod) => {
              const Icon = mod.icon;
              const isActive = activeTab === mod.key;
              const subMenus = getSubMenusForModule(mod.key);
              const isExpanded = expandedMenu === mod.key;

              return (
                <div key={mod.key} className="space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (subMenus.length > 0) {
                        if (activeTab !== mod.key) {
                          navigateAdminTab(mod.key);
                          setExpandedMenu(mod.key);
                        } else {
                          setExpandedMenu((prev) => (prev === mod.key ? null : mod.key));
                        }
                      } else {
                        navigateAdminTab(mod.key);
                        setExpandedMenu(null);
                      }
                    }}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition ${
                      isActive
                        ? 'bg-[#109E62] text-white font-semibold shadow-sm'
                        : 'text-emerald-100/80 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{mod.label}</span>
                    </span>
                    <span className="flex items-center gap-1.5 shrink-0">
                      {mod.key === 'produk_inventori' && lowStockCount > 0 ? (
                        <span className="bg-red-500 text-white font-bold text-[10px] px-1.5 py-0.5 rounded-full">
                          {lowStockCount}
                        </span>
                      ) : mod.key === 'transaksi' && pendingOrdersCount > 0 ? (
                        <span className="bg-emerald-300 text-emerald-950 font-bold text-[10px] px-1.5 py-0.5 rounded-full">
                          {pendingOrdersCount}
                        </span>
                      ) : null}
                      {subMenus.length > 0 && (
                        <ChevronDown
                          className={`w-3.5 h-3.5 transition-transform ${
                            isExpanded ? 'rotate-180' : ''
                          }`}
                        />
                      )}
                    </span>
                  </button>

                  {subMenus.length > 0 && isExpanded && (
                    <div className="pl-3 space-y-0.5 border-l border-white/15 ml-4">
                      {subMenus.map((sub) => {
                        const SubIcon = sub.icon;
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => {
                              sub.onSelect();
                              navigateAdminTab(mod.key);
                            }}
                            className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-[11px] transition ${
                              sub.active
                                ? 'bg-white/20 text-white font-semibold'
                                : 'text-emerald-100/75 hover:bg-white/10 hover:text-white'
                            }`}
                          >
                            <span className="flex items-center gap-2 truncate">
                              <SubIcon className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">{sub.label}</span>
                            </span>
                            {typeof sub.badge === 'number' && sub.badge > 0 && (
                              <span className="bg-white/20 text-white font-bold text-[10px] px-1.5 py-0.2 rounded-full tabular-nums">
                                {sub.badge}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        </div>

        <div className="pt-4 border-t border-white/10 space-y-2.5 text-[11px] text-emerald-100/80 px-1">
          <a
            href="/?view=order"
            target="_blank"
            rel="noreferrer"
            className="w-full py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition border border-white/10"
          >
            <ExternalLink className="w-3.5 h-3.5 text-emerald-300" /> Etalase Pelanggan
          </a>
          <div className="flex items-center justify-between text-[11px] bg-black/20 px-3 py-2 rounded-xl">
            <div className="truncate pr-2">
              <div className="font-semibold text-white truncate">{activeActorName}</div>
              <div className="text-[10px] text-emerald-300/80">{activeRole}</div>
            </div>
            <span className="text-[10px] text-emerald-300 shrink-0">
              ● {syncing ? 'Menyimpan' : apiConnected ? 'Sinkron' : 'Lokal'}
            </span>
          </div>
        </div>
      </aside>
      )}

      {/* Mobile Drawer when staff opens Admin on small screen */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 lg:hidden flex">
          <div className="w-64 bg-stone-900 text-stone-200 p-4 flex flex-col justify-between h-full">
            <div className="space-y-4 overflow-y-auto">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <img
                    src="/logo-dapoer-katendjo.png"
                    alt="Logo Dapoer Katendjo"
                    className="w-7 h-7 rounded-lg object-cover border border-emerald-500/40"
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
                  const subMenus = getSubMenusForModule(mod.key);
                  const isExpanded = expandedMenu === mod.key;
                  return (
                    <div key={mod.key} className="space-y-1">
                      <button
                        type="button"
                        onClick={() => {
                          if (subMenus.length > 0) {
                            if (activeTab !== mod.key) {
                              navigateAdminTab(mod.key);
                              setExpandedMenu(mod.key);
                            } else {
                              setExpandedMenu((prev) => (prev === mod.key ? null : mod.key));
                            }
                          } else {
                            navigateAdminTab(mod.key);
                            setExpandedMenu(null);
                            setMobileDrawerOpen(false);
                          }
                        }}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-xl transition ${
                          isActive
                            ? 'bg-emerald-600 text-white font-semibold'
                            : 'text-stone-300 hover:bg-stone-800'
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <Icon className="w-4 h-4" />
                          <span>{mod.label}</span>
                        </span>
                        {subMenus.length > 0 && (
                          <ChevronDown
                            className={`w-3.5 h-3.5 transition-transform ${
                              isExpanded ? 'rotate-180' : ''
                            }`}
                          />
                        )}
                      </button>
                      {subMenus.length > 0 && isExpanded && (
                        <div className="pl-3 space-y-0.5 border-l border-stone-700 ml-3.5">
                          {subMenus.map((sub) => {
                            const SubIcon = sub.icon;
                            return (
                              <button
                                key={sub.id}
                                type="button"
                                onClick={() => {
                                  sub.onSelect();
                                  setMobileDrawerOpen(false);
                                }}
                                className={`w-full flex items-center gap-2 px-3 py-1.5 rounded-lg text-[11px] transition ${
                                  sub.active
                                    ? 'bg-emerald-700/60 text-white font-semibold'
                                    : 'text-stone-400 hover:bg-stone-800 hover:text-white'
                                }`}
                              >
                                <SubIcon className="w-3.5 h-3.5" />
                                <span>{sub.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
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
              className="w-full py-2 rounded-xl bg-emerald-600 text-white font-bold text-xs"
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
            <button
              type="button"
              onClick={() => setSidebarHidden((v) => !v)}
              title={sidebarHidden ? 'Tampilkan Sidebar Menu' : 'Sembunyikan Sidebar Menu'}
              className="hidden lg:inline-flex p-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 border border-slate-200 text-slate-700 transition"
            >
              {sidebarHidden ? (
                <PanelLeftOpen className="w-4 h-4 text-[#0D945B]" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
            <div>
              <h1 className="font-bold text-base sm:text-lg text-slate-900 leading-tight">
                {activeTab === 'dasbor'
                  ? `Selamat datang, ${activeActorName} 👋`
                  : activeNavMeta.title}
              </h1>
              <p className="text-xs text-slate-500 hidden sm:block">
                {activeTab === 'dasbor'
                  ? 'Berikut ringkasan bisnis Dapoer Katendjo Anda'
                  : activeNavMeta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 bg-emerald-50 px-3 py-1.5 rounded-xl border border-emerald-200 text-xs font-bold text-emerald-900">
              <Handshake className="w-3.5 h-3.5 text-emerald-800" />
              <span>{activeActorName}</span>
              <span className="px-1.5 py-0.5 rounded bg-emerald-200/70 text-[10px]">{activeRole}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                localStorage.removeItem(STAFF_SESSION_KEY);
                logoutStaff();
                setIsStaffAuthenticated(false);
                navigateSurface('login');
              }}
              className="px-3 py-1.5 rounded-xl border border-stone-200 hover:bg-stone-100 text-stone-700 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" /> Keluar
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto space-y-5">
          {activeTab === 'dasbor' && (
            <ModuleDasbor
              state={state}
              role={activeRole}
              onNavigate={navigateAdminTab}
              onUpdateOrderStatus={(id, st) =>
                store.updateOrderStatus(id, st, activeActorName, activeRole)
              }
            />
          )}

          {activeTab === 'produk_inventori' && (
            <ModuleProdukInventori
              state={state}
              activeSubTab={produkSubTab}
              onChangeSubTab={setProdukSubTab}
              onToggleMenu={(id) =>
                store.toggleMenuAvailability(id, activeActorName, activeRole)
              }
              onAddMenu={(d) => store.addMenu(d, activeActorName, activeRole)}
              onUpdatePrice={(id, p, vp) =>
                store.updateMenuPrice(id, p, activeActorName, activeRole, vp)
              }
              onUpdateMenuRecipe={(id, recipe) =>
                store.updateMenuRecipe(id, recipe, activeActorName, activeRole)
              }
              onUpdateMenuImage={(id, img) =>
                store.updateMenuImage(id, img, activeActorName, activeRole)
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
              activeSubTab={pelangganSubTab}
              onChangeSubTab={setPelangganSubTab}
              canResetCustomerPin={activeRole === 'PEMILIK' || activeRole === 'KASIR'}
              onAddSupplier={(sup) => store.addSupplier(sup, activeActorName, activeRole)}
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
              activeSubTab={shownTransaksiSubTab}
              onChangeSubTab={setTransaksiSubTab}
              onUpdateOrderStatus={(id, st) =>
                store.updateOrderStatus(id, st, activeActorName, activeRole)
              }
              onSubmitPosOrder={store.submitOrder}
              onAppendOrderItems={store.appendOrderItems}
              onAdjustOpenBillItem={store.adjustOpenBillItem}
              onCancelOpenBill={store.cancelOpenBill}
              onSettleOrder={store.settleOrderPayment}
              onAddShiftReconciliation={store.addShiftReconciliation}
              onAddCashExpense={(e) =>
                store.addLedgerEntry(e, activeActorName, activeRole)
              }
              onAddReservation={(b) => store.addReservation(b, activeActorName, activeRole)}
              onUpdateReservationStatus={(id, st) =>
                store.updateReservationStatus(id, st, activeActorName, activeRole)
              }
            />
          )}

          {activeTab === 'laporan' && (
            <ModuleLaporanKeuangan
              state={state}
              activeSubTab={laporanSubTab}
              onChangeSubTab={setLaporanSubTab}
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
              onAddTable={store.addTable}
              onRemoveTable={store.removeTable}
              onSelectTableAndOpenMobile={(tableLabel) => {
                setMobileTablePreset(tableLabel);
                navigateSurface('order');
                store.showToast(`Etalase pemesanan dibuka untuk "${tableLabel}"`);
              }}
            />
          )}

          {activeTab === 'pegawai' && (
            <ModulePegawai
              state={state}
              activeRole={activeRole}
              activeEmployeeId={activeEmployeeId}
              activeSubTab={pegawaiSubTab}
              onChangeSubTab={setPegawaiSubTab}
              onSwitchRole={handleRoleChange}
              onSwitchEmployeeAccount={handleSwitchEmployeeAccount}
              onAddEmployee={store.addEmployee}
              onUpdateEmployee={store.updateEmployee}
              onToggleEmployeeStatus={store.toggleEmployeeStatus}
              onClockIn={(empId, status, note, options) =>
                store.clockInEmployee(empId, status, note, activeActorName, activeRole, options)
              }
              onClockOut={(attendanceId, options) =>
                store.clockOutEmployee(attendanceId, {
                  ...options,
                  actorName: activeActorName,
                  actorRole: activeRole,
                })
              }
              onUpdateAttendanceTasks={store.updateAttendanceTasks}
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

      <ToastViewport toast={toast} />
    </div>
  );
}

export default App;
