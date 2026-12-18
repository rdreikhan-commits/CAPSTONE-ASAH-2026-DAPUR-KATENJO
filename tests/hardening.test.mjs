// Uji pengerasan jalur publik: data internal tidak dikirim ke pengunjung, batas pendaftaran & tulis
// tanpa login, header keamanan, dan sel CSV yang aman dari formula Excel.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { csvCell } from '../src/lib/csv.ts';

const PORT = 4600 + Math.floor(Math.random() * 300);
const BASE = `http://localhost:${PORT}/api/v1`;
const dataDir = mkdtempSync(join(tmpdir(), 'katendjo-keras-'));
let server;

// Memakai salinan data/db.json (memuat hasil prediksi DS, berbeda dengan data awal bawaan).
copyFileSync('data/db.json', join(dataDir, 'db.json'));
const seed = JSON.parse(readFileSync('data/db.json', 'utf8'));
const owner = seed.employees.find((e) => e.role === 'PEMILIK' && e.username);

const call = (path, { method = 'GET', body, token, headers = {} } = {}) =>
  fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
let ownerToken;
const ownerTok = async () => {
  if (!ownerToken) {
    const r = await call('/auth/login', { method: 'POST', body: { username: owner.username, pin: owner.pin } });
    ownerToken = (await r.json()).token;
  }
  return ownerToken;
};
const view = async (token) => {
  const r = await call('/state', { token });
  return { state: await r.json(), etag: r.headers.get('etag') };
};
const put = (state, etag) => call('/state', { method: 'PUT', body: state, headers: { 'if-match': etag } });

function newCustomer(n, i) {
  return {
    id: `cust_uji_keras_${i}`, name: `UJI Keras ${i}`, username: `uji.keras${i}`, segment: 'Umum',
    phoneMasked: '0812-****-000' + i, phoneNormalized: `08120000900${i}`, pin: '2468', visits: 0, totalSpent: 0,
    loyaltyPoints: 50, privacyConsent: true, lastVisit: '-', isNewMember: true, welcomeDiscountUsed: false,
  };
}

before(async () => {
  server = spawn(process.execPath, ['server/index.js'], {
    env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, AUTH_SECRET: 'rahasia-uji-keras', VERCEL: '', REGISTER_PER_HOUR: '2' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('server tidak naik')), 15000);
    server.stdout.on('data', (d) => String(d).includes('running at') && (clearTimeout(t), resolve()));
    server.on('exit', (c) => reject(new Error(`server berhenti (${c})`)));
  });
});

after(() => {
  server?.kill();
  rmSync(dataDir, { recursive: true, force: true });
});

test('publik tidak menerima harga bahan, HPP menu, data kerja pegawai, dan hasil prediksi', async () => {
  const { state } = await view();
  for (const i of state.ingredients) {
    assert.ok(!('costPerGram' in i) && !('supplierId' in i), `bahan ${i.id} tanpa harga & supplier`);
  }
  for (const m of state.menus) assert.ok(!('cupCost' in m), `menu ${m.id} tanpa HPP`);
  for (const e of state.employees) {
    for (const k of ['username', 'kpiTarget', 'kpiScore', 'jobDesk', 'shift', 'workDays']) {
      assert.ok(!(k in e), `pegawai ${e.id} tanpa ${k}`);
    }
  }
  assert.ok(!('dsInsights' in state), 'hasil prediksi DS tidak dikirim');
  assert.ok(state.menus.every((m) => typeof m.price === 'number'), 'harga jual tetap ada');
});

test('staf tetap menerima data lengkap', async () => {
  const { state } = await view(await ownerTok());
  assert.ok(state.ingredients.every((i) => typeof i.costPerGram === 'number'));
  assert.ok(state.employees.some((e) => e.username));
  assert.ok('dsInsights' in state);
});

test('prediksi DS hanya untuk staf', async () => {
  assert.equal((await call('/analytics/predictions')).status, 401);
  assert.equal((await call('/analytics/predictions', { token: await ownerTok() })).status, 200);
});

test('pesanan tamu dari tampilan publik tidak menghapus harga bahan, HPP, dan data pegawai', async () => {
  const before = (await view(await ownerTok())).state;
  const pub = await view();
  const n = structuredClone(pub.state);
  const menu = n.menus.find((m) => m.stockMode !== 'ETALASE_BATCH' && (m.recipe || []).length > 0);
  const ids = n.orders.map((o) => Number(String(o.id).replace(/\D/g, '')) || 0);
  const id = `ORD-${Math.max(104, ...ids) + 1}`;
  const finIds = n.ledger.map((l) => Number(String(l.id).replace(/\D/g, '')) || 0);
  n.orders.unshift({
    id, time: 'Baru saja', period: 'today', channel: 'Mobile Self-Order', customer: 'UJI Tamu Keras', table: 'Meja 01',
    items: [{ menuId: menu.id, name: menu.name, qty: 1, price: menu.price }],
    subtotal: menu.price, discount: 0, total: menu.price, promoCode: 'NONE', payment: 'QRIS (Di Kasir)',
    paymentStatus: 'PAID', status: 'Baru', notes: '',
  });
  n.ledger.unshift({
    id: `FIN-${Math.max(301, ...finIds) + 1}`, time: 'Baru saja', period: 'today', category: 'Penjualan Aplikasi',
    flowGroup: 'OPERASIONAL', desc: `Pesanan #${id}`, method: 'QRIS', type: 'INCOME', amount: menu.price,
  });
  n.menus.find((m) => m.id === menu.id).soldCount += 1;
  for (const r of menu.recipe) n.ingredients.find((i) => i.id === r.ingId).usedGram += r.gram;
  const res = await put(n, pub.etag);
  assert.equal(res.status, 200, await res.clone().text());

  const after = (await view(await ownerTok())).state;
  const costs = (s) => s.ingredients.map((i) => [i.id, i.costPerGram, i.supplierId]);
  assert.deepEqual(costs(after), costs(before), 'harga bahan & supplier utuh');
  assert.deepEqual(after.menus.map((m) => m.cupCost), before.menus.map((m) => m.cupCost), 'HPP menu utuh');
  assert.deepEqual(after.employees, before.employees, 'data pegawai utuh');
  assert.deepEqual(after.dsInsights, before.dsInsights, 'prediksi DS utuh');
  const used = after.ingredients.find((i) => i.id === menu.recipe[0].ingId).usedGram;
  assert.ok(used > before.ingredients.find((i) => i.id === menu.recipe[0].ingId).usedGram, 'stok tetap terpotong');
});

test('header keamanan dipasang dan X-Powered-By disembunyikan', async () => {
  const res = await call('/health');
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('x-frame-options'), 'DENY');
  assert.ok(res.headers.get('referrer-policy'));
  assert.match(res.headers.get('content-security-policy') || '', /frame-ancestors 'none'/);
  assert.equal(res.headers.get('x-powered-by'), null);
});

test('halaman di Vercel juga mendapat header keamanan (vercel.json)', () => {
  const cfg = JSON.parse(readFileSync('vercel.json', 'utf8'));
  const all = (cfg.headers || []).flatMap((h) => h.headers.map((x) => x.key.toLowerCase()));
  for (const k of ['content-security-policy', 'x-frame-options', 'x-content-type-options', 'referrer-policy']) {
    assert.ok(all.includes(k), `vercel.json memuat ${k}`);
  }
});

test('pendaftaran akun tanpa login dibatasi per alamat IP', async () => {
  const statuses = [];
  for (let i = 1; i <= 3; i += 1) {
    const pub = await view();
    const n = structuredClone(pub.state);
    n.customers.unshift(newCustomer(n, i));
    statuses.push((await put(n, pub.etag)).status);
  }
  assert.deepEqual(statuses, [200, 200, 429], 'akun ketiga dari IP yang sama ditolak (batas uji: 2)');
});

test('sel CSV yang diawali tanda rumus dinetralkan', () => {
  assert.equal(csvCell('=HYPERLINK("http://x","klik")'), `"'=HYPERLINK(""http://x"",""klik"")"`);
  for (const s of ['+1', '@SUM(A1)', '\t=1', '-cmd']) assert.ok(csvCell(s).startsWith(`"'`), s);
  assert.equal(csvCell('Budi'), '"Budi"');
  assert.equal(csvCell(-25000), '-25000', 'angka negatif tetap angka');
  assert.equal(csvCell('-25.000'), '"-25.000"', 'teks angka negatif tidak diubah');
});
