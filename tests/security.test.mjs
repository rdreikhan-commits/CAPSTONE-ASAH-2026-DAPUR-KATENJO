// Uji keamanan jalur publik (tanpa login staf) terhadap server sungguhan dengan data sementara.
// Setiap tes mewakili satu temuan; nama tes menyebut apa yang HARUS terjadi.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInitialState } from '../server/defaultState.js';

const PORT = 3950 + Math.floor(Math.random() * 40);
const BASE = `http://localhost:${PORT}/api/v1`;
const DS_KEY = 'kunci-ds-uji';
const dataDir = mkdtempSync(join(tmpdir(), 'katendjo-sec-'));
let server;

const seed = createInitialState();
const owner = seed.employees.find((e) => e.role === 'PEMILIK' && e.username);
const custPin = (id) => seed.customers.find((c) => c.id === id).pin;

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
/** Ambil state + versinya seperti browser. */
const fetchState = async (token) => {
  const r = await call('/state', { token });
  return { state: await r.json(), etag: r.headers.get('etag') };
};
/** Kirim state seperti browser (dengan If-Match). */
const putState = (state, etag, token) => call('/state', { method: 'PUT', body: state, token, headers: { 'if-match': etag } });

/** Pesanan self-order sah: 2x menu biasa untuk pelanggan cust_4, persis seperti yang dibuat browser. */
function selfOrder(state, { qty = 2, discount = 0, price } = {}) {
  const s = structuredClone(state);
  const menu = s.menus.find((m) => m.stockMode !== 'ETALASE_BATCH' && (m.recipe || []).length > 0);
  const cust = s.customers.find((c) => c.id === 'cust_4');
  const itemPrice = price ?? menu.price;
  const subtotal = itemPrice * qty;
  const total = subtotal - discount;
  const id = `ORD-UJI-${Math.random().toString(36).slice(2, 7)}`;
  s.orders.unshift({
    id, customer: cust.name, customerId: cust.id, table: 'Meja 01', channel: 'Mobile Self-Order',
    items: [{ menuId: menu.id, name: menu.name, qty, price: itemPrice }],
    subtotal, discount, total, promoCode: 'NONE', payment: 'QRIS (Di Kasir)',
    paymentStatus: 'PAID', status: 'Baru', time: 'Baru saja',
  });
  s.ledger.unshift({
    id: `FIN-UJI-${id}`, time: 'Baru saja', period: 'today', type: 'INCOME', category: 'Penjualan Aplikasi',
    flowGroup: 'OPERASIONAL', desc: `Pesanan ${id}`, method: 'QRIS', amount: total,
  });
  menu.soldCount += qty;
  for (const r of menu.recipe) s.ingredients.find((i) => i.id === r.ingId).usedGram += r.gram * qty;
  cust.visits += 1;
  cust.totalSpent += total;
  cust.loyaltyPoints += Math.floor(total / 1000);
  s.stockLogs.unshift({ id: `sl_${id}`, time: 'Baru saja', type: 'OUT', title: id, detail: 'uji' });
  s.activityLogs.unshift({ id: `act_${id}`, time: 'Baru saja', actor: cust.name, role: 'PELANGGAN', module: 'Penjualan Online', action: 'uji' });
  return s;
}

before(async () => {
  server = spawn(process.execPath, ['server/index.js'], {
    env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, AUTH_SECRET: 'rahasia-uji-keamanan', DS_INGEST_KEY: DS_KEY, VERCEL: '' },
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

test('publik tidak menerima PIN & nomor HP pelanggan, gaji & HP pegawai', async () => {
  const { state } = await fetchState();
  for (const c of state.customers) {
    assert.equal('pin' in c, false, `${c.id} memuat pin`);
    assert.equal('phoneNormalized' in c, false, `${c.id} memuat nomor HP penuh`);
  }
  for (const e of state.employees) {
    assert.equal('monthlySalary' in e, false, `${e.id} memuat gaji`);
    assert.equal('phone' in e, false, `${e.id} memuat nomor HP`);
  }
});

test('staf tetap melihat gaji, tapi PIN pelanggan tidak dikirim ke siapa pun', async () => {
  const { state } = await fetchState(await ownerTok());
  assert.ok(state.employees.some((e) => 'monthlySalary' in e));
  assert.ok(state.customers.some((c) => 'phoneNormalized' in c));
  for (const c of state.customers) assert.equal('pin' in c, false);
});

test('login pelanggan diperiksa server: PIN benar masuk, salah/potongan nama ditolak', async () => {
  const login = (identifier, pin) => call('/customers/login', { method: 'POST', body: { identifier, pin } });
  const ok = await login('anissya.putri', custPin('cust_1'));
  assert.equal(ok.status, 200);
  const body = await ok.json();
  assert.equal(body.customer.id, 'cust_1');
  assert.equal('pin' in body.customer, false);
  assert.equal((await login('anissya.putri', '0000')).status, 401);
  assert.equal((await login('a', custPin('cust_1'))).status, 401, 'potongan nama tidak boleh cukup');
  assert.equal((await login('tidak.ada', '1234')).status, 401);
});

test('PUT /state tanpa If-Match ditolak (428)', async () => {
  const { state } = await fetchState();
  assert.equal((await call('/state', { method: 'PUT', body: state })).status, 428);
});

test('jawaban bentrok versi (409) tidak membocorkan data tersembunyi', async () => {
  const { state } = await fetchState();
  const res = await putState(state, '"versi-basi"');
  assert.equal(res.status, 409);
  const body = await res.json();
  assert.ok(body.state.customers.every((c) => !('phoneNormalized' in c) && !('pin' in c)));
  assert.ok(body.state.employees.every((e) => !('monthlySalary' in e)));
});

test('self-order yang sah tetap diterima, dan data tersembunyi tidak ikut terhapus', async () => {
  // Budi masuk akun dulu (token pelanggan), seperti di aplikasi.
  const login = await call('/customers/login', { method: 'POST', body: { identifier: 'budi.santoso', pin: custPin('cust_4') } });
  const custHeaders = { 'x-customer-token': (await login.json()).token };
  const r = await call('/state', { headers: custHeaders });
  const state = await r.json();
  const res = await call('/state', {
    method: 'PUT',
    body: selfOrder(state),
    headers: { 'if-match': r.headers.get('etag'), ...custHeaders },
  });
  assert.equal(res.status, 200, JSON.stringify(await res.clone().json()));
  const { state: staffView } = await fetchState(await ownerTok());
  assert.ok(staffView.customers.find((c) => c.id === 'cust_4').phoneNormalized, 'nomor HP tetap ada');
  assert.ok(staffView.employees.every((e) => 'monthlySalary' in e), 'gaji tetap ada');
  const again = await call('/customers/login', { method: 'POST', body: { identifier: 'budi.santoso', pin: custPin('cust_4') } });
  assert.equal(again.status, 200, 'PIN pelanggan tidak hilang setelah state disimpan');
});

test('publik tidak bisa menaikkan poin pelanggan lain', async () => {
  const { state, etag } = await fetchState();
  state.customers.find((c) => c.id === 'cust_1').loyaltyPoints = 9_999_999;
  assert.equal((await putState(state, etag)).status, 403);
});

test('publik tidak bisa mengirim pesanan lunas Rp0 atau dengan harga sendiri', async () => {
  const { state, etag } = await fetchState();
  const menuPrice = state.menus.find((m) => m.stockMode !== 'ETALASE_BATCH' && (m.recipe || []).length > 0).price;
  assert.equal((await putState(selfOrder(state, { discount: menuPrice * 2 }), etag)).status, 403, 'total Rp0');
  assert.equal((await putState(selfOrder(state, { price: 1 }), etag)).status, 403, 'harga Rp1');
});

test('publik tidak bisa menambah pemasukan fiktif', async () => {
  const { state, etag } = await fetchState();
  state.ledger.unshift({
    id: 'FIN-FIKTIF', time: 'x', period: 'today', type: 'INCOME', category: 'Penjualan Aplikasi',
    flowGroup: 'OPERASIONAL', desc: 'fiktif', method: 'QRIS', amount: 50_000_000,
  });
  assert.equal((await putState(state, etag)).status, 403);
});

test('publik tidak bisa mengubah etalase, dsInsights, atau mengisi stok terpakai sembarangan', async () => {
  const base = await fetchState();
  const et = structuredClone(base.state);
  et.etalase[0].cookedQty += 100;
  assert.equal((await putState(et, base.etag)).status, 403, 'etalase');
  const ds = structuredClone(base.state);
  ds.dsInsights = { modelVersion: 'palsu' };
  // dsInsights tidak dikirim ke publik; kiriman publik diabaikan dan nilai server dipertahankan.
  const dsRes = await putState(ds, base.etag);
  assert.ok([200, 403].includes(dsRes.status), 'dsInsights');
  const after = await (await call('/state', { token: await ownerTok() })).json();
  assert.notEqual(after.dsInsights?.modelVersion, 'palsu', 'dsInsights server tidak berubah');
  base.etag = (await fetchState()).etag;
  const used = structuredClone(base.state);
  used.ingredients[0].usedGram += 999_999;
  assert.equal((await putState(used, base.etag)).status, 403, 'usedGram');
});

test('prediksi DS hanya dari staf atau pemegang kunci DS', async () => {
  const body = {
    modelVersion: 'uji',
    demandForecast: [{ menuId: 'cof_1', menuName: 'V.60', predictedQtyNext7d: 5, confidence: 0.5, trend: 'stabil' }],
  };
  assert.equal((await call('/analytics/predictions', { method: 'POST', body })).status, 401);
  assert.equal((await call('/analytics/predictions', { method: 'POST', body, headers: { 'x-ds-key': 'salah' } })).status, 401);
  assert.equal((await call('/analytics/predictions', { method: 'POST', body, headers: { 'x-ds-key': DS_KEY } })).status, 200);
  assert.equal((await call('/analytics/predictions', { method: 'POST', body, token: await ownerTok() })).status, 200);
});

test('daftar akun: data wajar diterima, HP ganda/poin besar/ganti PIN orang lain ditolak', async () => {
  const fresh = await fetchState();
  const add = (state, extra) => {
    const s = structuredClone(state);
    s.customers.unshift({
      id: `cust_uji_${Math.random().toString(36).slice(2, 7)}`, name: 'UJI Daftar', username: 'uji.daftar',
      segment: 'Umum', phoneMasked: '0812****0001', phoneNormalized: '081200000001', pin: '4321',
      visits: 0, totalSpent: 0, loyaltyPoints: 50, privacyConsent: true, lastVisit: '-',
      isNewMember: true, welcomeDiscountUsed: false, ...extra,
    });
    return s;
  };
  assert.equal((await putState(add(fresh.state, { loyaltyPoints: 999_999 }), fresh.etag)).status, 403, 'poin awal besar');
  const ok = await putState(add(fresh.state), fresh.etag);
  assert.equal(ok.status, 200);
  const login = await call('/customers/login', { method: 'POST', body: { identifier: 'uji.daftar', pin: '4321' } });
  assert.equal(login.status, 200, 'akun baru bisa login');

  const next = await fetchState();
  const dup = add(next.state, { username: 'uji.dua', name: 'UJI Dua' });
  assert.equal((await putState(dup, next.etag)).status, 400, 'nomor HP ganda');
  const steal = structuredClone(next.state);
  steal.customers.find((c) => c.id === 'cust_1').pin = '1111';
  assert.equal((await putState(steal, next.etag)).status, 403, 'ganti PIN pelanggan lain');
});

test('health memberi tahu apakah AUTH_SECRET sudah diatur', async () => {
  const body = await (await call('/health')).json();
  assert.equal(body.authSecretConfigured, true);
});
