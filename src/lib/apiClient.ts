/// <reference types="vite/client" />
import axios from 'axios';
import type { AiInsightRecord, AppState, DataSciencePredictions, Employee } from '../types';

const baseURL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

export const apiClient = axios.create({
  baseURL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// ---- Sesi staf: token dari server disimpan di browser dan dikirim di setiap permintaan ----
const AUTH_TOKEN_KEY = 'dapoer_katendjo_staff_token_v1';
export const AUTH_EXPIRED_EVENT = 'katendjo:auth-expired';

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(AUTH_TOKEN_KEY, token);
    else localStorage.removeItem(AUTH_TOKEN_KEY);
  } catch {
    // abaikan galat penyimpanan
  }
}

// ---- Sesi pelanggan: token pelanggan (terpisah dari token staf) & kode pesanan tamu ----
// Server hanya mengirim detail akun & pesanan milik pengunjung ini; milik orang lain hanya nomornya.
const CUSTOMER_TOKEN_KEY = 'dapoer_katendjo_customer_token_v1';
const ORDER_REFS_KEY = 'dapoer_katendjo_order_refs_v1';
const MAX_ORDER_REFS = 30;
/** Dipicu setelah login/keluar pelanggan supaya data dimuat ulang sesuai akun. */
export const STATE_REFRESH_EVENT = 'katendjo:state-refresh';

export function getCustomerToken(): string | null {
  try {
    return localStorage.getItem(CUSTOMER_TOKEN_KEY);
  } catch {
    return null;
  }
}

function setCustomerToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(CUSTOMER_TOKEN_KEY, token);
    else localStorage.removeItem(CUSTOMER_TOKEN_KEY);
  } catch {
    // abaikan galat penyimpanan
  }
  window.dispatchEvent(new Event(STATE_REFRESH_EVENT));
}

function getOrderRefs(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(ORDER_REFS_KEY) || '[]');
    return Array.isArray(raw) ? raw.filter((r) => typeof r === 'string') : [];
  } catch {
    return [];
  }
}

/** Kode acak untuk pesanan tamu baru; disimpan di browser ini agar status pesanannya bisa dilihat. */
export function newOrderRef(): string {
  const ref =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
  try {
    localStorage.setItem(ORDER_REFS_KEY, JSON.stringify([ref, ...getOrderRefs()].slice(0, MAX_ORDER_REFS)));
  } catch {
    // abaikan galat penyimpanan
  }
  return ref;
}

apiClient.interceptors.request.use((config) => {
  const token = getAuthToken();
  if (token) config.headers.set('Authorization', `Bearer ${token}`);
  const customerToken = getCustomerToken();
  if (customerToken) config.headers.set('x-customer-token', customerToken);
  const refs = getOrderRefs();
  if (refs.length > 0) config.headers.set('x-order-refs', refs.join(','));
  return config;
});

apiClient.interceptors.response.use(
  (res) => res,
  (err) => {
    // Token ditolak server (kedaluwarsa / akun dinonaktifkan): paksa masuk ulang.
    const url = String(err?.config?.url || '');
    // Server mewajibkan ganti PIN bawaan dulu: kembali ke halaman login (di sana PIN bisa diganti).
    const mustChangePin = err?.response?.status === 403 && err?.response?.data?.code === 'PIN_CHANGE_REQUIRED';
    if (
      (err?.response?.status === 401 || mustChangePin) &&
      getAuthToken() &&
      !url.includes('/auth/login') &&
      !url.includes('/auth/pin') &&
      !url.includes('/customers/login')
    ) {
      setAuthToken(null);
      window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
    }
    return Promise.reject(err);
  }
);

export interface StaffLoginResult {
  employee: Employee;
  /** PIN yang dipakai masih PIN bawaan dari data awal. */
  mustChangePin: boolean;
  /** Server (instalasi sungguhan) mewajibkan PIN bawaan diganti sebelum aplikasi bisa dipakai. */
  pinChangeRequired: boolean;
  /**
   * Bila ganti PIN wajib: token sementara yang hanya berlaku untuk mengganti PIN. Token ini sengaja
   * tidak dipasang sebagai sesi aktif, supaya pengambilan data rutin tidak ditolak server.
   */
  pinChangeToken: string | null;
}

export async function loginStaff(username: string, pin: string): Promise<StaffLoginResult> {
  const res = await apiClient.post<{
    ok: boolean;
    token: string;
    employee: Employee;
    mustChangePin?: boolean;
    pinChangeRequired?: boolean;
  }>('/api/v1/auth/login', { username, pin });
  const pinChangeRequired = Boolean(res.data.pinChangeRequired);
  if (!pinChangeRequired) setAuthToken(res.data.token);
  return {
    employee: res.data.employee,
    mustChangePin: Boolean(res.data.mustChangePin),
    pinChangeRequired,
    pinChangeToken: pinChangeRequired ? res.data.token : null,
  };
}

/** Login pelanggan diperiksa di server (PIN tidak pernah dikirim ke browser). */
export async function loginCustomer(identifier: string, pin: string): Promise<{ id: string; name: string }> {
  const res = await apiClient.post<{ ok: boolean; token: string; customer: { id: string; name: string } }>(
    '/api/v1/customers/login',
    { identifier, pin }
  );
  setCustomerToken(res.data.token);
  return res.data.customer;
}

/** Keluar: token dihapus di browser dan dicabut di server (bila server tak terjangkau, cukup dihapus). */
export function logoutCustomer(): void {
  const token = getCustomerToken();
  setCustomerToken(null);
  if (token) void apiClient.post('/api/v1/customers/logout', {}, { headers: { 'x-customer-token': token } }).catch(() => {});
}

/** Cabut satu token staf di server (tanpa menunggu; gagal jaringan diabaikan). */
export function revokeStaffToken(token: string | null): void {
  if (token) void apiClient.post('/api/v1/auth/logout', {}, { headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
}

export function logoutStaff(): void {
  const token = getAuthToken();
  setAuthToken(null);
  revokeStaffToken(token);
}

/** Cek PIN pegawai di server (absensi). Mengembalikan true bila cocok. */
export async function verifyStaffPin(employeeId: string, pin: string): Promise<boolean> {
  try {
    await apiClient.post('/api/v1/auth/verify-pin', { employeeId, pin });
    return true;
  } catch (err) {
    if (axios.isAxiosError(err) && err.response?.status === 422) return false;
    throw err;
  }
}

export async function setStaffPin(
  employeeId: string,
  newPin: string,
  currentPin?: string,
  /** Token sementara dari login dengan PIN bawaan (lihat pinChangeToken). */
  authToken?: string
): Promise<void> {
  const res = await apiClient.put<{ ok: boolean; token?: string }>(
    '/api/v1/auth/pin',
    { employeeId, newPin, currentPin },
    authToken ? { headers: { Authorization: `Bearer ${authToken}` } } : undefined
  );
  // Ganti PIN sendiri: sesi lama dicabut server, jadi pakai token baru yang dikirim balik.
  if (res.data.token) setAuthToken(res.data.token);
}

/** Reset PIN pelanggan yang lupa PIN (Pemilik/Kasir). Login pelanggan di perangkat lain ikut keluar. */
export async function resetCustomerPin(customerId: string, newPin: string): Promise<void> {
  await apiClient.put(`/api/v1/customers/${encodeURIComponent(customerId)}/pin`, { newPin });
}

export function extractApiError(err: unknown, fallback = 'Terjadi kesalahan jaringan.'): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as
      | { error?: string; details?: string[] }
      | undefined;
    if (data?.details && data.details.length > 0) {
      return `${data.error || 'Validasi gagal'}: ${data.details.join('; ')}`;
    }
    if (data?.error) return data.error;
    if (err.code === 'ECONNABORTED') return 'Waktu tunggu server habis (timeout).';
    if (!err.response) return 'Server backend tidak dapat dihubungi.';
  }
  if (err instanceof Error) return err.message;
  return fallback;
}

// Versi state di server (ETag). Dikirim balik lewat If-Match supaya server bisa menolak (409)
// simpanan dari salinan yang sudah basi, alih-alih menimpa perubahan perangkat lain.
let knownStateRev: string | null = null;

function revFromHeaders(headers: unknown): string | null {
  const raw = (headers as { etag?: string } | undefined)?.etag;
  return raw ? raw.replace(/^W\//, '').replace(/^"|"$/g, '') : null;
}

export class StateConflictError extends Error {
  constructor(public readonly serverState: AppState, public readonly rev: string | null) {
    super('Data sudah diubah dari perangkat lain.');
    this.name = 'StateConflictError';
  }
}

export async function fetchAppState(): Promise<AppState> {
  const res = await apiClient.get<AppState>('/api/v1/state');
  knownStateRev = revFromHeaders(res.headers);
  return res.data;
}

export async function saveAppState(nextState: AppState): Promise<void> {
  try {
    const res = await apiClient.put<{ ok: boolean; rev?: string; customerToken?: string }>(
      '/api/v1/state',
      nextState,
      { headers: knownStateRev ? { 'If-Match': `"${knownStateRev}"` } : undefined }
    );
    knownStateRev = res.data?.rev ?? revFromHeaders(res.headers) ?? knownStateRev;
    // Akun yang baru didaftarkan langsung masuk: server mengirim token pelanggannya.
    if (res.data?.customerToken) setCustomerToken(res.data.customerToken);
  } catch (err) {
    if (axios.isAxiosError(err) && err.response?.status === 409 && err.response.data?.state) {
      knownStateRev = err.response.data.rev ?? revFromHeaders(err.response.headers) ?? null;
      throw new StateConflictError(err.response.data.state as AppState, knownStateRev);
    }
    throw err;
  }
}

export async function resetAppState(): Promise<AppState> {
  const res = await apiClient.post<AppState>('/api/v1/reset');
  knownStateRev = revFromHeaders(res.headers);
  return res.data;
}

export async function uploadMenuImageApi(menuId: string, dataUrl: string): Promise<string> {
  const res = await apiClient.post<{ ok: boolean; url: string }>('/api/v1/uploads/menu-image', {
    menuId,
    dataUrl,
  });
  return res.data.url;
}

export async function requestGenAiRecommendation(params: {
  prompt: string;
  focus: 'sales' | 'stock' | 'promo' | 'finance';
  simulateError?: boolean;
}): Promise<{ item: AiInsightRecord; history: AiInsightRecord[] }> {
  const res = await apiClient.post<{
    ok: boolean;
    item: AiInsightRecord;
    history: AiInsightRecord[];
  }>('/api/v1/ai/recommendations', params);
  return { item: res.data.item, history: res.data.history };
}

export async function fetchGenAiHistory(): Promise<AiInsightRecord[]> {
  const res = await apiClient.get<{ ok: boolean; data: AiInsightRecord[] }>('/api/v1/ai/history');
  return res.data.data || [];
}

export interface MenuRecommendationResult {
  items: Array<{ menuId: string; name: string; reason: string; type: 'cross_sell' | 'popular' }>;
  upgrades: Array<{ fromMenuId: string; toMenuId: string; reason: string }>;
  source: string;
}

// Rekomendasi menu "sering dipesan bersama" (model tim AI, dipanggil lewat backend)
export async function fetchMenuRecommendations(
  menuIds: string[],
  limit = 3
): Promise<MenuRecommendationResult> {
  const res = await apiClient.post<{ ok: boolean } & MenuRecommendationResult>(
    '/api/v1/ai/menu-recommendations',
    { menuIds, limit },
    { timeout: 8000 }
  );
  return { items: res.data.items || [], upgrades: res.data.upgrades || [], source: res.data.source };
}

export interface ExpenseAccountSuggestion {
  noRek: string;
  namaRek: string;
  appCategory: string | null;
  confidence: number;
  top3: Array<{ noRek: string; namaRek: string; probability: number }>;
  modelVersion: string;
}

// Saran akun pembukuan dari deskripsi pengeluaran (model tim AI, dipanggil lewat backend)
export async function suggestExpenseAccount(desc: string): Promise<ExpenseAccountSuggestion> {
  const res = await apiClient.post<{ ok: boolean } & ExpenseAccountSuggestion>(
    '/api/v1/ai/expense-classify',
    { desc },
    { timeout: 8000 }
  );
  return res.data;
}

export interface FinancialNarrativeMetrics {
  periodLabel: string;
  netRevenue: number;
  grossProfit: number;
  grossMarginPct: number;
  netProfit: number;
  netMarginPct: number;
  totalCashOpex: number;
  netOperatingCashFlow: number;
  opexByCategory: Record<string, number>;
  lowStockCount: number;
  lowStockNames: string[];
  topSellerName: string | null;
  topSellerQty: number | null;
}

export interface FinancialInsight {
  id: string;
  severity: 'good' | 'warning' | 'info';
  text: string;
}

export interface FinancialNarrativeResult {
  narrative: string;
  insights: FinancialInsight[];
  generatedAt: string;
}

// Ringkasan keuangan naratif + insight bundling dari angka yang sudah dihitung frontend
export async function fetchFinancialNarrative(
  metrics: FinancialNarrativeMetrics
): Promise<FinancialNarrativeResult> {
  const res = await apiClient.post<{ ok: boolean } & FinancialNarrativeResult>(
    '/api/v1/ai/finance-narrative',
    metrics,
    { timeout: 8000 }
  );
  return { narrative: res.data.narrative, insights: res.data.insights, generatedAt: res.data.generatedAt };
}

// Chatbot model lokal. Timeout panjang karena GPU kecil memproses satu permintaan per giliran.
export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface ChatCartItem {
  menuId: string;
  name: string;
  qty: number;
  price: number;
}

export interface ChatResult {
  reply: string;
  advice: string | null;
  actions: Array<{ type: 'add_to_cart'; items: ChatCartItem[] }>;
  source: 'model' | 'keyword' | 'chat' | 'offer' | 'none';
}

const CHAT_TIMEOUT = 50000; // sedikit di atas batas backend (AI_CHAT_TIMEOUT_MS, 45 detik)

export async function askCustomerChat(message: string, history: ChatTurn[], cart: string[]): Promise<ChatResult> {
  const res = await apiClient.post<ChatResult>(
    '/api/v1/chat/customer',
    { message, history, cart },
    { timeout: CHAT_TIMEOUT }
  );
  return res.data;
}

export async function askOwnerChat(message: string, history: ChatTurn[], ownerKey: string): Promise<ChatResult> {
  const res = await apiClient.post<ChatResult>(
    '/api/v1/chat/owner',
    { message, history },
    { timeout: CHAT_TIMEOUT, headers: { 'X-Owner-Key': ownerKey } }
  );
  return res.data;
}

export async function fetchDataSciencePredictions(): Promise<DataSciencePredictions> {
  const res = await apiClient.get<{ ok: boolean; data: DataSciencePredictions }>(
    '/api/v1/analytics/predictions'
  );
  return res.data.data;
}
