import axios from 'axios';
import { createRequire } from 'node:module';

/**
 * Header kunci untuk layanan AI (FastAPI). Nama kunci: AI_API_KEY, sama di kedua sisi.
 * AI_RECOMMENDER_KEY adalah nama lama; masih dibaca supaya env yang sudah terpasang tetap jalan.
 */
export function aiHeaders() {
  const key = process.env.AI_API_KEY || process.env.AI_RECOMMENDER_KEY;
  return key ? { 'X-API-Key': key } : {};
}

export function computeDataSciencePredictions(state) {
  if (state.dsInsights && Array.isArray(state.dsInsights.demandForecast)) {
    return state.dsInsights;
  }

  const demandForecast = [...(state.menus || [])]
    .sort((a, b) => (b.soldCount || 0) - (a.soldCount || 0))
    .slice(0, 5)
    .map((m, idx) => ({
      menuId: m.id,
      menuName: m.name,
      predictedQtyNext7d: Math.max(8, Math.round((m.soldCount || 10) * (1.15 - idx * 0.03))),
      confidence: Number((0.91 - idx * 0.03).toFixed(2)),
      trend: idx < 3 ? 'naik' : 'stabil',
    }));

  const restockAlerts = (state.ingredients || [])
    .map((ing) => {
      const remain = Math.max(0, ing.initialGram + ing.restockGram - ing.usedGram);
      const dailyUse = Math.max(15, Math.round((ing.usedGram || 100) / 7));
      const daysUntilEmpty = Number((remain / dailyUse).toFixed(1));
      return {
        ingId: ing.id,
        ingName: ing.name,
        daysUntilEmpty,
        recommendedRestockGram: Math.max(500, ing.minGram * 2),
      };
    })
    .sort((a, b) => a.daysUntilEmpty - b.daysUntilEmpty)
    .slice(0, 4);

  return {
    modelVersion: 'katendjo-ds-forecast-v1.0',
    generatedAt: new Date().toISOString(),
    demandForecast,
    restockAlerts,
  };
}

// ================= Rekomendasi Menu (model tim AI Engineering) =================
// Model dilatih dari nama item Olsera, sedangkan aplikasi memakai id menu sendiri.
// ai-engineering/config/menu_mapping.json menghubungkan keduanya.
const requireJson = createRequire(import.meta.url);
let menuMapping = null;

function getMenuMapping() {
  if (menuMapping) return menuMapping;
  const { mapping } = requireJson('../ai-engineering/config/menu_mapping.json');
  const appToOlsera = new Map();
  const olseraToApp = new Map();
  for (const row of mapping) {
    appToOlsera.set(row.app_menu_id, row.olsera_items);
    for (const name of row.olsera_items) {
      if (!olseraToApp.has(name)) olseraToApp.set(name, row.app_menu_id);
    }
  }
  menuMapping = { appToOlsera, olseraToApp };
  return menuMapping;
}

// Ganti nama item Olsera di kalimat alasan (mis. "AYAM GORENG - BOILER") dengan nama menu di aplikasi
function toAppNames(text, olseraToApp, menuById) {
  let out = String(text || '');
  const names = [...olseraToApp.keys()].filter((n) => out.includes(n)).sort((a, b) => b.length - a.length);
  for (const n of names) {
    const menu = menuById.get(olseraToApp.get(n));
    if (menu) out = out.split(n).join(menu.name);
  }
  return out;
}

/**
 * Ambil saran menu untuk isi keranjang.
 * Tidak pernah melempar error: bila layanan AI mati/lambat, kembalikan daftar kosong
 * supaya proses checkout pelanggan tidak terganggu.
 */
export async function getMenuRecommendations({ menuIds, limit = 3, menus }) {
  const empty = (source) => ({ items: [], upgrades: [], source });
  const baseUrl = (process.env.AI_RECOMMENDER_URL || '').replace(/\/+$/, '');
  if (!baseUrl) return empty('disabled');

  const { appToOlsera, olseraToApp } = getMenuMapping();
  const cartIds = [...new Set(menuIds)];
  const cartOlsera = cartIds.map((id) => appToOlsera.get(id)?.[0]).filter(Boolean);
  if (cartOlsera.length === 0) return empty('no_mapping');

  const menuById = new Map(menus.map((m) => [m.id, m]));
  const usable = (id) => id && !cartIds.includes(id) && menuById.get(id)?.available;

  try {
    const headers = aiHeaders();
    const { data } = await axios.post(
      `${baseUrl}/api/v1/recommendations`,
      { cart_items: cartOlsera, limit: Math.min(10, limit + 5) },
      { headers, timeout: Number(process.env.AI_RECOMMENDER_TIMEOUT_MS || 4000) }
    );

    const items = [];
    for (const rec of data.recommendations || []) {
      const id = olseraToApp.get(rec.product_name);
      if (!usable(id) || items.some((x) => x.menuId === id)) continue;
      items.push({
        menuId: id,
        name: menuById.get(id).name,
        reason: toAppNames(rec.reason, olseraToApp, menuById),
        type: rec.recommendation_type,
      });
      if (items.length >= limit) break;
    }

    const upgrades = (data.upgrades || [])
      .map((u) => ({
        fromMenuId: olseraToApp.get(u.from_item),
        toMenuId: olseraToApp.get(u.to_item),
        reason: u.reason,
      }))
      .filter((u) => cartIds.includes(u.fromMenuId) && usable(u.toMenuId));

    return { items, upgrades, source: data.model_version || 'ai-recommender' };
  } catch (err) {
    console.warn('[menu-recommendations] layanan AI tidak tersedia:', err.message);
    return empty('unavailable');
  }
}

// ================= Klasifikasi Pengeluaran -> Akun Pembukuan (model tim AI Engineering) =================
// "jenis" akun (lihat ai-engineering/config/expense_accounts.json) dipetakan ke salah satu dari
// 4 kategori yang sudah ada di form Pengeluaran Kasir, supaya saran AI bisa langsung dipakai di UI
// yang ada tanpa mengubah skema data ledger.
const JENIS_TO_APP_CATEGORY = {
  bahan_baku: 'Belanja Stok Bahan Baku',
  perlengkapan: 'Kemasan & Perlengkapan',
  tagihan: 'Operasional & Utilitas',
  gaji: 'Gaji & Upah Staf',
};

export async function classifyExpense(desc) {
  const baseUrl = (process.env.AI_RECOMMENDER_URL || '').replace(/\/+$/, '');
  if (!baseUrl) {
    const err = new Error('Klasifikasi pengeluaran belum diaktifkan (AI_RECOMMENDER_URL).');
    err.statusCode = 503;
    throw err;
  }
  try {
    const headers = aiHeaders();
    const { data } = await axios.post(
      `${baseUrl}/api/v1/expense/classify`,
      { desc },
      { headers, timeout: Number(process.env.AI_RECOMMENDER_TIMEOUT_MS || 4000) }
    );
    return {
      noRek: data.no_rek,
      namaRek: data.nama_rek,
      appCategory: JENIS_TO_APP_CATEGORY[data.jenis] || null,
      confidence: data.confidence,
      top3: (data.top3 || []).map((t) => ({ noRek: t.no_rek, namaRek: t.nama_rek, probability: t.probability })),
      modelVersion: data.model_version,
    };
  } catch (err) {
    const status = err.response?.status;
    if (status === 422 || status === 401) throw Object.assign(new Error(err.response.data?.detail || err.message), { statusCode: status });
    const wrapped = new Error('Layanan klasifikasi pengeluaran sedang tidak tersedia.');
    wrapped.statusCode = 503;
    throw wrapped;
  }
}

// ================= Ringkasan Keuangan Naratif + Insight Bundling (model tim AI Engineering) =================
// Angka keuangan dihitung di frontend (src/lib/accounting.ts, computeFinancialStatements) --
// endpoint ini cuma menerima angka yang SUDAH benar lalu mengubahnya jadi insight + narasi
// Bahasa Indonesia (rule-based, tanpa model/LLM, supaya tidak ada resiko salah angka).
export async function generateFinancialNarrative(metrics) {
  const baseUrl = (process.env.AI_RECOMMENDER_URL || '').replace(/\/+$/, '');
  if (!baseUrl) {
    const err = new Error('Ringkasan keuangan naratif belum diaktifkan (AI_RECOMMENDER_URL).');
    err.statusCode = 503;
    throw err;
  }
  try {
    const headers = aiHeaders();
    const { data } = await axios.post(
      `${baseUrl}/api/v1/finance/narrative`,
      {
        period_label: metrics.periodLabel,
        net_revenue: metrics.netRevenue,
        gross_profit: metrics.grossProfit,
        gross_margin_pct: metrics.grossMarginPct,
        net_profit: metrics.netProfit,
        net_margin_pct: metrics.netMarginPct,
        total_cash_opex: metrics.totalCashOpex,
        net_operating_cash_flow: metrics.netOperatingCashFlow,
        opex_by_category: metrics.opexByCategory || {},
        low_stock_count: metrics.lowStockCount || 0,
        low_stock_names: metrics.lowStockNames || [],
        top_seller_name: metrics.topSellerName ?? null,
        top_seller_qty: metrics.topSellerQty ?? null,
      },
      { headers, timeout: Number(process.env.AI_RECOMMENDER_TIMEOUT_MS || 4000) }
    );
    return {
      narrative: data.narrative,
      insights: (data.insights || []).map((i) => ({ id: i.id, severity: i.severity, text: i.text })),
      generatedAt: data.generated_at,
    };
  } catch (err) {
    const status = err.response?.status;
    if (status === 422 || status === 401) throw Object.assign(new Error(err.response.data?.detail || err.message), { statusCode: status });
    const wrapped = new Error('Layanan ringkasan keuangan sedang tidak tersedia.');
    wrapped.statusCode = 503;
    throw wrapped;
  }
}

// ================= Chatbot (layanan Python; model bahasa lewat OpenRouter atau Ollama) =================
// Aturan member ini mengikuti logika checkout di aplikasi pelanggan.
const MEMBER_RULES = [
  'Member baru: diskon 20% satu kali dan bonus 50 poin (tidak bisa digabung dengan voucher).',
  'Setiap belanja Rp1.000 mendapat 1 poin; 1 poin bernilai potongan Rp100.',
];

// Hanya data publik yang dikirim untuk chat pembeli: tanpa order, keuangan, pegawai, atau pelanggan.
function publicCatalog(state) {
  const settings = state.settings || {};
  return {
    menus: (state.menus || []).map(({ id, name, category, price, available, desc, soldCount }) => ({
      id, name, category, price, available, desc, soldCount,
    })),
    promos: (state.promos || [])
      .filter((p) => p.active)
      .map(({ code, title, type, value, minSpend, active }) => ({ code, title, type, value, minSpend, active })),
    outlet: {
      openHours: settings.openHours,
      address: settings.address,
      facilities: settings.facilities,
      whatsapp: settings.whatsapp,
    },
    memberRules: MEMBER_RULES,
  };
}

export async function askChatbot(role, { message, history, cart }, state) {
  const fail = (status, text) => Object.assign(new Error(text), { statusCode: status });
  const baseUrl = (process.env.AI_RECOMMENDER_URL || '').replace(/\/+$/, '');
  if (!baseUrl) throw fail(503, 'Chatbot belum diaktifkan (AI_RECOMMENDER_URL).');

  const body =
    role === 'owner'
      ? { message, history, promos: state.promos || [] }
      : { message, history, cart, catalog: publicCatalog(state) };
  try {
    const headers = aiHeaders();
    const { data } = await axios.post(`${baseUrl}/api/v1/chat/${role}`, body, {
      headers,
      timeout: Number(process.env.AI_CHAT_TIMEOUT_MS || 45000),
    });
    return data;
  } catch (err) {
    console.warn(`[chatbot ${role}]`, err.message);
    const detail = role === 'owner' && typeof err.response?.data?.detail === 'string' ? err.response.data.detail : '';
    throw fail(503, detail || 'Asisten sedang tidak tersedia. Coba lagi sebentar.');
  }
}
