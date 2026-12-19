import assert from 'node:assert/strict';
import test from 'node:test';
import http from 'node:http';
import { askChatbot } from '../server/aiService.js';

const PESAN = 'Data penjualan Olsera tidak tersedia di server ini, jadi asisten pemilik belum bisa menjawab.';

// Layanan AI tiruan yang selalu menjawab 503 dengan detail seperti FastAPI.
async function withDownService(fn) {
  const server = http.createServer((req, res) => {
    req.resume();
    req.on('end', () => {
      res.statusCode = 503;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ detail: PESAN }));
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const prev = process.env.AI_RECOMMENDER_URL;
  process.env.AI_RECOMMENDER_URL = `http://127.0.0.1:${server.address().port}`;
  try {
    return await fn();
  } finally {
    if (prev === undefined) delete process.env.AI_RECOMMENDER_URL;
    else process.env.AI_RECOMMENDER_URL = prev;
    server.close();
  }
}

test('pemilik melihat pesan jelas dari layanan AI saat data penjualan tidak ada', () =>
  withDownService(async () => {
    await assert.rejects(
      askChatbot('owner', { message: 'omzet', history: [] }, { promos: [] }),
      (err) => err.statusCode === 503 && err.message === PESAN
    );
  }));

test('pembeli tidak pernah menerima detail internal layanan AI', () =>
  withDownService(async () => {
    await assert.rejects(
      askChatbot('customer', { message: 'halo', history: [], cart: [] }, { menus: [], promos: [] }),
      (err) => err.statusCode === 503 && !err.message.includes('Olsera')
    );
  }));
