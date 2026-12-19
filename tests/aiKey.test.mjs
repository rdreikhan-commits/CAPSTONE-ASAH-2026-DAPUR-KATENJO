import assert from 'node:assert/strict';
import test from 'node:test';
import http from 'node:http';
import { aiHeaders, getMenuRecommendations } from '../server/aiService.js';

// Menjalankan fungsi dengan nilai env tertentu lalu mengembalikan env seperti semula.
async function withEnv(vars, fn) {
  const names = ['AI_API_KEY', 'AI_RECOMMENDER_KEY', 'AI_RECOMMENDER_URL'];
  const before = Object.fromEntries(names.map((n) => [n, process.env[n]]));
  for (const n of names) delete process.env[n];
  Object.assign(process.env, vars);
  try {
    return await fn();
  } finally {
    for (const n of names) {
      if (before[n] === undefined) delete process.env[n];
      else process.env[n] = before[n];
    }
  }
}

test('aiHeaders memakai AI_API_KEY', () =>
  withEnv({ AI_API_KEY: 'kunci-baru' }, () => {
    assert.deepEqual(aiHeaders(), { 'X-API-Key': 'kunci-baru' });
  }));

test('aiHeaders masih membaca nama lama AI_RECOMMENDER_KEY', () =>
  withEnv({ AI_RECOMMENDER_KEY: 'kunci-lama' }, () => {
    assert.deepEqual(aiHeaders(), { 'X-API-Key': 'kunci-lama' });
  }));

test('AI_API_KEY menang bila nama lama juga ada', () =>
  withEnv({ AI_API_KEY: 'baru', AI_RECOMMENDER_KEY: 'lama' }, () => {
    assert.deepEqual(aiHeaders(), { 'X-API-Key': 'baru' });
  }));

test('tanpa kunci tidak ada header', () =>
  withEnv({}, () => {
    assert.deepEqual(aiHeaders(), {});
  }));

test('header kunci benar-benar terkirim ke layanan AI', async () => {
  let seen = null;
  const server = http.createServer((req, res) => {
    seen = req.headers['x-api-key'] ?? null;
    req.resume();
    req.on('end', () => {
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ recommendations: [], upgrades: [], unknown_items: [], model_version: 'stub' }));
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  try {
    await withEnv({ AI_API_KEY: 'rahasia-uji', AI_RECOMMENDER_URL: `http://127.0.0.1:${port}` }, async () => {
      // cof_1 ada di menu_mapping.json, jadi permintaan sampai ke layanan
      await getMenuRecommendations({ menuIds: ['cof_1'], limit: 3, menus: [{ id: 'cof_1', name: 'V.60', available: true }] });
    });
    assert.equal(seen, 'rahasia-uji');
  } finally {
    server.close();
  }
});
