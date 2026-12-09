import assert from 'node:assert/strict';
import test from 'node:test';
import http from 'node:http';
import { getMenuRecommendations } from '../server/aiService.js';

// Server lokal sekali pakai yang berperan sebagai layanan Python (ai-engineering) di uji ini,
// supaya tidak perlu menjalankan FastAPI sungguhan untuk menguji logika filter di Express.
function startStubRecommender(responseBody) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
      });
      req.on('end', () => {
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(responseBody));
      });
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

test('getMenuRecommendations menyaring menu yang sedang tidak tersedia di katalog hidup', async () => {
  // Model Python (dilatih dari riwayat Olsera) tidak tahu status stok hari ini, jadi
  // ia tetap boleh menyarankan "TAHU LADA GARAM" meski menu itu sedang habis di aplikasi.
  // Penyaringan status live harus terjadi di Express (getMenuRecommendations), bukan di model.
  const stub = await startStubRecommender({
    recommendations: [
      { product_name: 'PISANG GORENG', score: 0.9, reason: 'sering dipesan bersama V60', recommendation_type: 'cross_sell' },
      { product_name: 'TAHU LADA GARAM', score: 0.8, reason: 'sering dipesan bersama V60', recommendation_type: 'cross_sell' },
    ],
    upgrades: [],
    unknown_items: [],
    fallback_used: false,
    model_version: 'stub-v1',
  });
  const { port } = stub.address();
  const prevUrl = process.env.AI_RECOMMENDER_URL;
  process.env.AI_RECOMMENDER_URL = `http://127.0.0.1:${port}`;

  // app_menu_id dan olsera_items nyata dari ai-engineering/config/menu_mapping.json
  const menus = [
    { id: 'cof_1', name: 'V.60 Lokal', available: true },
    { id: 'des_7', name: 'Pisang Goreng Katenjo', available: true },
    { id: 'des_8', name: 'Tahu Lada Garam', available: false }, // sedang habis/dinonaktifkan
  ];

  try {
    const result = await getMenuRecommendations({ menuIds: ['cof_1'], limit: 5, menus });
    assert.equal(result.items.length, 1, 'hanya menu yang available yang boleh disarankan');
    assert.equal(result.items[0].menuId, 'des_7');
    assert.ok(
      !result.items.some((i) => i.menuId === 'des_8'),
      'menu yang available:false tidak boleh ikut disarankan'
    );
  } finally {
    stub.close();
    if (prevUrl === undefined) delete process.env.AI_RECOMMENDER_URL;
    else process.env.AI_RECOMMENDER_URL = prevUrl;
  }
});

test('getMenuRecommendations tidak pernah melempar error saat layanan AI mati (fail-open)', async () => {
  const prevUrl = process.env.AI_RECOMMENDER_URL;
  process.env.AI_RECOMMENDER_URL = 'http://127.0.0.1:1'; // port yang pasti menolak koneksi

  const menus = [{ id: 'cof_1', name: 'V.60 Lokal', available: true }];
  try {
    const result = await getMenuRecommendations({ menuIds: ['cof_1'], limit: 5, menus });
    assert.deepEqual(result.items, []);
    assert.equal(result.source, 'unavailable');
  } finally {
    if (prevUrl === undefined) delete process.env.AI_RECOMMENDER_URL;
    else process.env.AI_RECOMMENDER_URL = prevUrl;
  }
});
