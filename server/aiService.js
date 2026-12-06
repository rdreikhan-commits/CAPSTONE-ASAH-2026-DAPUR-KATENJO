import axios from 'axios';

function buildOperationalContext(state) {
  const topMenus = [...(state.menus || [])]
    .sort((a, b) => (b.soldCount || 0) - (a.soldCount || 0))
    .slice(0, 5)
    .map((m) => `${m.name} (${m.soldCount} terjual, Rp ${m.price})`);

  const lowStock = (state.ingredients || [])
    .filter((i) => i.initialGram + i.restockGram - i.usedGram <= i.minGram)
    .slice(0, 5)
    .map((i) => `${i.name} (sisa ${Math.round(i.initialGram + i.restockGram - i.usedGram)}${i.unit})`);

  const totalRevenue = (state.orders || []).reduce((s, o) => s + (o.total || 0), 0);

  return {
    outlet: state.settings?.name || 'Dapoer Katendjo',
    totalOrders: (state.orders || []).length,
    totalRevenue,
    topMenus,
    lowStock,
  };
}

export async function generateGenAiInsight({ prompt, focus, state, simulateError }) {
  if (simulateError) {
    const err = new Error('Layanan Gen AI eksternal sedang sibuk atau tidak merespons (simulasi kegagalan).');
    err.statusCode = 503;
    throw err;
  }

  const ctx = buildOperationalContext(state);
  const apiKey = process.env.GEMINI_API_KEY;

  if (apiKey) {
    try {
      const systemContext = `Anda adalah asisten bisnis UMKM untuk ${ctx.outlet}. Data saat ini: total order ${ctx.totalOrders}, omzet Rp ${ctx.totalRevenue}, menu terlaris: ${ctx.topMenus.join('; ')}, bahan menipis: ${ctx.lowStock.length ? ctx.lowStock.join('; ') : 'aman'}. Fokus: ${focus}. Jawab singkat, praktis, dan berbasis angka dalam bahasa Indonesia.`;
      const response = await axios.post(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          contents: [{ parts: [{ text: `${systemContext}\n\nPertanyaan pengguna: ${prompt}` }] }],
        },
        { timeout: 12000 }
      );
      const text =
        response.data?.candidates?.[0]?.content?.parts?.[0]?.text ||
        'Tidak ada respons teks dari layanan Gen AI.';
      return {
        provider: 'Gemini 2.0 Flash (Backend API)',
        answer: text.trim(),
      };
    } catch (apiErr) {
      const err = new Error(
        `Gagal menghubungi layanan Gen AI: ${apiErr.response?.data?.error?.message || apiErr.message}`
      );
      err.statusCode = 502;
      throw err;
    }
  }

  // Fallback cerdas berbasis data real outlet ketika GEMINI_API_KEY belum dikonfigurasi
  const topMenuText = ctx.topMenus[0] || 'Kopi Susu Gula Aren';
  const lowStockText =
    ctx.lowStock.length > 0
      ? `Segera restock: ${ctx.lowStock.join(', ')}.`
      : 'Seluruh bahan baku saat ini berada di atas batas minimum.';

  const focusResponses = {
    sales: `Berdasarkan ${ctx.totalOrders} transaksi (omzet Rp ${ctx.totalRevenue.toLocaleString('id-ID')}), menu terlaris adalah ${topMenuText}. Rekomendasi: buat paket bundling menu utama dengan minuman favorit untuk menaikkan rata-rata nilai order 12-18%.`,
    stock: `Status inventori ${ctx.outlet}: ${lowStockText} Pastikan batch etalase Resto dimasak sesuai proyeksi jam sibuk agar waste tetap di bawah 3%.`,
    promo: `Strategi promo untuk "${prompt}": kombinasikan diskon member baru 20% dengan penukaran poin loyalitas pada menu margin tinggi (${topMenuText}) agar pelanggan kembali memesan.`,
    finance: `Ringkasan keuangan ${ctx.outlet}: total omzet tercatat Rp ${ctx.totalRevenue.toLocaleString('id-ID')} dari ${ctx.totalOrders} transaksi. Pertahankan rasio HPP terhadap omzet di kisaran 30-35% dan pantau beban operasional di Laporan Keuangan.`,
  };

  return {
    provider: 'Dapoer Katendjo Backend AI Service',
    answer: focusResponses[focus] || focusResponses.sales,
  };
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
