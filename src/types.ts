export type UserRole = 'PEMILIK' | 'KASIR' | 'DAPUR' | 'WAITERS';

export type ViewMode = 'split' | 'mobile' | 'desktop';

export type PeriodFilter = 'today' | 'week' | 'month' | 'year' | 'all';

export type OrderStatus = 'Baru' | 'Diproses' | 'Selesai';

export type AdminModuleKey =
  | 'dasbor'
  | 'produk_inventori'
  | 'marketing'
  | 'pelanggan_supplier'
  | 'transaksi'
  | 'laporan'
  | 'penjualan_online'
  | 'pegawai'
  | 'kemitraan'
  | 'pengaturan';

export interface Ingredient {
  id: string;
  code: string;
  name: string;
  unitType: 'CAFE' | 'RESTO';
  unit: 'g' | 'ml' | 'pcs';
  packInfo: string;
  initialGram: number;
  restockGram: number;
  usedGram: number;
  wasteGram: number;
  minGram: number;
  costPerGram: number; // exact Rp per gram/ml/pcs
  supplierId: string;
}

export interface RecipeItem {
  ingId: string;
  gram: number;
}

export type MenuCategory =
  | 'Coffee'
  | 'Milk Base'
  | 'Juice'
  | 'Mocktail'
  | 'Tea'
  | 'Dessert'
  | 'Makanan';

export interface MenuItem {
  id: string;
  name: string;
  category: MenuCategory;
  stockMode: 'DIRECT_BOM' | 'ETALASE_BATCH';
  price: number;
  cupCost?: number;
  badge: string;
  desc: string;
  image: string;
  available: boolean;
  soldCount: number;
  recipe: RecipeItem[];
}

export interface EtalaseItem {
  menuId: string;
  menuName: string;
  category: MenuCategory;
  cookedQty: number;
  soldQty: number;
  wasteQty: number;
  unitCostHPP: number;
  totalCookedCost: number;
  totalSoldCost: number;
  totalWasteCost: number;
  lastCookedAt: string;
}

export interface PromoVoucher {
  code: string;
  title: string;
  subtitle: string;
  type: 'PERCENT' | 'FIXED';
  value: number; // e.g., 20 for 20%, or 5000 for Rp 5.000
  minSpend: number;
  usageCount: number;
  totalDiscountGiven: number;
  active: boolean;
  targetSegment: string;
  bannerImage?: string;
}

export interface OrderItem {
  menuId: string;
  name: string;
  qty: number;
  price: number;
}

export interface Order {
  id: string;
  time: string;
  createdAt: string;
  period: 'today' | 'week' | 'month';
  channel: 'Mobile Self-Order' | 'POS Walk-in';
  customer: string;
  customerId?: string;
  /** Kode acak pesanan tamu: hanya browser pemesannya yang bisa melihat detail pesanan ini. */
  clientRef?: string;
  table: string;
  items: OrderItem[];
  subtotal: number;
  discount: number;
  total: number;
  promoCode: string;
  payment: string;
  paymentStatus?: 'PAID' | 'UNPAID';
  status: OrderStatus;
  notes: string;
}

export type CashFlowCategory = 'OPERASIONAL' | 'INVESTASI' | 'PENDANAAN';

export interface LedgerEntry {
  id: string;
  time: string;
  createdAt: string;
  period: 'today' | 'week' | 'month';
  category: string;
  flowGroup: CashFlowCategory;
  desc: string;
  method: string;
  type: 'INCOME' | 'EXPENSE';
  amount: number;
}

export interface StockLog {
  id: string;
  time: string;
  type: 'IN' | 'OUT' | 'WASTE';
  title: string;
  detail: string;
}

export type AssetCategory = 'Peralatan Dapur' | 'Elektronik/Kasir' | 'Furnitur';
export type DepreciationMethod = 'STRAIGHT_LINE' | 'DOUBLE_DECLINING';

export interface FixedAsset {
  id: string;
  code: string;
  name: string;
  category: AssetCategory;
  acquisitionDate: string;
  cost: number; // C
  residualValue: number; // S
  usefulLifeYears: number; // n
  method: DepreciationMethod;
  monthsDepreciatedBeforePeriod: number;
  includeMonthlyDepInPeriod: boolean;
}

export interface Customer {
  id: string;
  name: string;
  username?: string;
  pin?: string;
  segment: 'Pelajar/Mahasiswa' | 'Komunitas' | 'Umum';
  phoneMasked: string;
  phoneNormalized?: string;
  visits: number;
  totalSpent: number;
  loyaltyPoints: number;
  privacyConsent: boolean;
  lastVisit: string;
  isNewMember?: boolean;
  welcomeDiscountUsed?: boolean;
}

export interface Supplier {
  id: string;
  code: string;
  name: string;
  category: string;
  contact: string;
  paymentTerm: string;
  totalPurchased: number;
  outstandingDebt: number;
}

export interface PurchaseOrder {
  id: string;
  time: string;
  supplierId: string;
  supplierName: string;
  ingId: string;
  ingName: string;
  qtyGram: number;
  totalCost: number;
  payMethod: 'Tunai / Kas' | 'Tunai (Kas Pribadi / Owner)' | 'Transfer Bank' | 'Utang Supplier (Tempo)';
}

export type EmployeeDivision =
  | 'Manajemen'
  | 'Kasir & Frontliner'
  | 'Barista & Kafe'
  | 'Dapur & Resto'
  | 'Waiters & Floor';

export interface Employee {
  id: string;
  name: string;
  username?: string;
  pin?: string;
  division?: EmployeeDivision;
  role: UserRole;
  roleLabel: string;
  shift: string;
  workDays?: string;
  status: 'Aktif' | 'Libur';
  monthlySalary: number;
  phone: string;
  jobDesk?: string[];
  kpiTarget?: string;
  kpiScore?: number;
}

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  roleLabel: string;
  date: string;
  checkIn: string;
  checkOut?: string;
  status: 'Hadir' | 'Terlambat' | 'Izin' | 'Sakit' | 'Alpha';
  note?: string;
  tasksDone?: number;
  tasksTotal?: number;
}

export interface ActivityLog {
  id: string;
  time: string;
  actor: string;
  role: UserRole | 'PELANGGAN';
  module: string;
  action: string;
}

export interface ShiftReconciliation {
  id: string;
  time: string;
  cashier: string;
  shiftName: string;
  systemCash: number;
  actualCash: number;
  systemQris: number;
  actualQris: number;
  diffCash: number;
  diffQris: number;
  note: string;
}

export interface OutletSettings {
  name: string;
  tagline: string;
  ownerName: string;
  whatsapp: string;
  address: string;
  openHours: string;
  facilities: string[];
  receiptHeader: string;
  receiptFooter: string;
  wifiInfo: string;
  showGramOnReceipt: boolean;
  socialLinks: {
    instagram: string;
    tiktok: string;
    whatsappOrder: string;
    maps: string;
  };
}

export interface AiInsightRecord {
  id: string;
  createdAt: string;
  focus: 'sales' | 'stock' | 'promo' | 'finance';
  prompt: string;
  provider: string;
  answer: string;
}

export interface DataSciencePredictions {
  modelVersion: string;
  generatedAt: string;
  demandForecast: Array<{
    menuId: string;
    menuName: string;
    predictedQtyNext7d: number;
    confidence: number;
    trend: 'naik' | 'stabil' | 'turun';
  }>;
  restockAlerts?: Array<{
    ingId: string;
    ingName: string;
    daysUntilEmpty: number;
    recommendedRestockGram: number;
  }>;
}

export interface DiningTable {
  id: string;
  code: string;
  name: string;
  zone: 'Lantai 1 (Indoor)' | 'Lantai 2 (Area Nugas)' | 'Semi-Outdoor' | 'Layanan Cepat';
  capacity: number;
  desc: string;
}

export interface ReservationBooking {
  id: string;
  type: 'Reservasi Meja' | 'Catering / Paket Acara';
  customerName: string;
  phone: string;
  eventName: string;
  eventDate: string;
  eventTime: string;
  tableOrArea: string;
  packageName: string;
  paxCount: number;
  estimatedTotal: number;
  dpAmount: number;
  status: 'Booking' | 'DP Masuk' | 'Dikonfirmasi' | 'Selesai' | 'Batal';
  notes?: string;
  createdAt: string;
}

export interface AppState {
  ingredients: Ingredient[];
  menus: MenuItem[];
  etalase: EtalaseItem[];
  promos: PromoVoucher[];
  orders: Order[];
  ledger: LedgerEntry[];
  stockLogs: StockLog[];
  fixedAssets: FixedAsset[];
  customers: Customer[];
  suppliers: Supplier[];
  purchases: PurchaseOrder[];
  employees: Employee[];
  attendances?: AttendanceRecord[];
  activityLogs: ActivityLog[];
  shiftReconciliations: ShiftReconciliation[];
  settings: OutletSettings;
  salesReturn: number;
  otherTaxExpense: number;
  baseInitialCash: number;
  baseOwnerCapitalOffset: number;
  aiHistory?: AiInsightRecord[];
  dsInsights?: DataSciencePredictions;
  tables?: DiningTable[];
  reservations?: ReservationBooking[];
}
