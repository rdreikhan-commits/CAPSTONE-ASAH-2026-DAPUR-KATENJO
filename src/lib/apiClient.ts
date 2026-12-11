/// <reference types="vite/client" />
import axios from 'axios';
import type { AiInsightRecord, AppState, DataSciencePredictions } from '../types';

const baseURL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

export const apiClient = axios.create({
  baseURL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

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

export async function fetchAppState(): Promise<AppState> {
  const res = await apiClient.get<AppState>('/api/v1/state');
  return res.data;
}

export async function saveAppState(nextState: AppState): Promise<void> {
  await apiClient.put('/api/v1/state', nextState);
}

export async function resetAppState(): Promise<AppState> {
  const res = await apiClient.post<AppState>('/api/v1/reset');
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
