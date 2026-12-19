// Uji data yang terlihat oleh pengunjung tanpa login staf: data keuangan tidak dikirim, pesanan &
// akun orang lain hanya berupa nomor, dan akun pelanggan hanya bisa dipakai pemiliknya.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { createInitialState } from '../server/defaultState.js';

const PORT = 4000 + Math.floor(Math.random() * 40);
const BASE = `http://localhost:${PORT}/api/v1`;
const DS_KEY = 'kunci-ds-uji-publik';
const dataDir = mkdtempSync(join(tmpdir(), 'katendjo-publik-'));
let server;

const seed = createInitialState();
const owner = seed.employees.find((e) => e.role === 'PEMILIK' && e.username);
const budi = seed.customers.find((c) => c.id === 'cust_4');
const anissya = seed.customers.find((c) => c.id === 'cust_1');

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
const customerToken = async (c) => {
  const r = await call('/customers/login', { method: 'POST', body: { identifier: c.username, pin: c.pin } });
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.ok(body.token, 'login pelanggan memberi token');
  return body.token;
};
const view = async (headers = {}, token) => {
  const r = await call('/state', { headers, token });
  return { state: await r.json(), etag: r.headers.get('etag') };
};
const put = (state, etag, headers = {}) =>
  call('/state', { method: 'PUT', body: state, headers: { 'if-match': etag, ...headers } });

/** Pesanan self-order seperti yang dibuat browser. */
function addOrder(s, { customer = 'UJI Tamu', customerId, clientRef, discount = 0 } = {}) {
  const n = structuredClone(s);
  const menu = n.menus.find((m) => m.stockMode !== 'ETALASE_BATCH' && (m.recipe || []).length > 0);
  const subtotal = menu.price;
  const total = subtotal - discount;
  const ids = n.orders.map((o) => Number(String(o.id).replace(/\D/g, '')) || 0);
  const id = `ORD-${Math.max(104, ...ids) + 1}`;
  const finIds = n.ledger.map((l) => Number(String(l.id).replace(/\D/g, '')) || 0);
  n.orders.unshift({
    id, time: 'Baru saja', period: 'today', channel: 'Mobile Self-Order', customer,
    ...(customerId ? { customerId } : {}), table: 'Meja 01',
    items: [{ menuId: menu.id, name: menu.name, qty: 1, price: menu.price }],
    subtotal, discount, total, promoCode: 'NONE', payment: 'QRIS (Di Kasir)', paymentStatus: 'PAID',
    status: 'Baru', notes: '', ...(clientRef ? { clientRef } : {}),
  });
  n.ledger.unshift({
    id: `FIN-${Math.max(301, ...finIds) + 1}`, time: 'Baru saja', period: 'today', category: 'Penjualan Aplikasi',
    flowGroup: 'OPERASIONAL', desc: `Pesanan #${id}`, method: 'QRIS', type: 'INCOME', amount: total,
  });
  n.menus.find((m) => m.id === menu.id).soldCount += 1;
  for (const r of menu.recipe) n.ingredients.find((i) => i.id === r.ingId).usedGram += r.gram;
  n.stockLogs.unshift({ id: `sl_${id}`, time: 'Baru saja', type: 'OUT', title: id, detail: 'uji' });
  n.activityLogs.unshift({ id: `act_${id}`, time: 'Baru saja', actor: customer, role: 'PELANGGAN', module: 'Penjualan Online', action: 'uji' });
  return { state: n, id, total };
}

before(async () => {
  server = spawn(process.execPath, ['server/index.js'], {
    env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, AUTH_SECRET: 'rahasia-uji-publik', DS_INGEST_KEY: DS_KEY, VERCEL: '', AI_RECOMMENDER_URL: '' },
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

test('publik tidak menerima data keuangan & operasional internal', async () => {
  const { state } = await view();
  assert.ok(state.ledger.length > 0, 'nomor jurnal tetap ada untuk penomoran');
  for (const l of state.ledger) assert.deepEqual(Object.keys(l), ['id'], 'jurnal hanya nomor');
  for (const k of ['fixedAssets', 'purchases', 'suppliers', 'shiftReconciliations', 'attendances', 'stockLogs', 'activityLogs', 'aiHistory']) {
    assert.deepEqual(state[k] ?? [], [], `${k} kosong untuk publik`);
  }
  for (const k of ['salesReturn', 'otherTaxExpense', 'baseInitialCash', 'baseOwnerCapitalOffset']) {
    assert.equal(state[k], 0, `${k} tidak dikirim`);
  }
});

test('publik hanya melihat nomor pesanan & akun orang lain', async () => {
  const { state } = await view();
  assert.equal(state.orders.length, seed.orders.length);
  for (const o of state.orders) assert.ok(!('total' in o) && !('items' in o) && o.customer === '', `pesanan ${o.id} tersembunyi`);
  for (const c of state.customers) assert.ok(!('loyaltyPoints' in c) && !('totalSpent' in c) && c.name === '', `akun ${c.id} tersembunyi`);
});

test('staf dan pipeline DS tetap menerima data lengkap', async () => {
  const staff = (await view({}, await ownerTok())).state;
  assert.ok(staff.ledger.every((l) => typeof l.amount === 'number'));
  assert.equal(staff.fixedAssets.length, seed.fixedAssets.length);
  assert.ok(staff.orders.every((o) => typeof o.total === 'number'));
  const ds = (await view({ 'x-ds-key': DS_KEY })).state;
  assert.ok(ds.orders.every((o) => typeof o.total === 'number'), 'DS melihat total pesanan');
  assert.ok(ds.customers.every((c) => !('pin' in c)), 'PIN tetap tidak dikirim');
  const salah = (await view({ 'x-ds-key': 'salah' })).state;
  assert.ok(salah.orders.every((o) => !('total' in o)), 'kunci salah = publik');
});

test('jawaban /state tidak boleh dipakai ulang dari cache browser', async () => {
  const pub = await call('/state');
  assert.equal(pub.headers.get('cache-control'), 'no-store');
  // Browser yang masih punya salinan publik bertanya "berubah?"; staf harus tetap menerima data lengkap.
  const staff = await call('/state', { token: await ownerTok(), headers: { 'if-none-match': pub.headers.get('etag') } });
  assert.equal(staff.status, 200);
  assert.ok((await staff.json()).orders.every((o) => Array.isArray(o.items)));
});

test('pesan galat yang disengaja (mis. layanan AI belum aktif) tetap sampai ke pengguna', async () => {
  const res = await call('/ai/expense-classify', { method: 'POST', token: await ownerTok(), body: { desc: 'beli es batu' } });
  assert.equal(res.status, 503);
  assert.match((await res.json()).error, /belum diaktifkan/i);
});

test('GET /orders hanya untuk staf', async () => {
  assert.equal((await call('/orders')).status, 401);
  assert.equal((await call('/orders', { token: await ownerTok() })).status, 200);
});

test('pelanggan yang login melihat akun & pesanannya sendiri saja', async () => {
  const tok = await customerToken(anissya);
  const { state } = await view({ 'x-customer-token': tok });
  const me = state.customers.find((c) => c.id === anissya.id);
  assert.equal(me.name, anissya.name);
  assert.equal(typeof me.loyaltyPoints, 'number');
  const mine = state.orders.filter((o) => o.customer === anissya.name);
  assert.ok(mine.length >= 1 && mine.every((o) => typeof o.total === 'number'));
  const others = state.orders.filter((o) => o.customer !== anissya.name);
  assert.ok(others.every((o) => !('total' in o)));
  assert.ok(state.customers.filter((c) => c.id !== anissya.id).every((c) => c.name === ''));
  // Token staf di header pelanggan (atau sebaliknya) tidak berlaku.
  const palsu = (await view({ 'x-customer-token': await ownerTok() })).state;
  assert.ok(palsu.customers.every((c) => c.name === ''));
});

test('pesanan tamu dari tampilan publik tersimpan tanpa menghapus data tersembunyi', async () => {
  const before = (await view({}, await ownerTok())).state;
  const pub = await view();
  const ref = randomUUID();
  const { state, id, total } = addOrder(pub.state, { clientRef: ref });
  const res = await put(state, pub.etag);
  assert.equal(res.status, 200, JSON.stringify(await res.clone().json()));

  const afterState = (await view({}, await ownerTok())).state;
  assert.equal(afterState.ledger.length, before.ledger.length + 1);
  assert.ok(afterState.ledger.every((l) => typeof l.amount === 'number'), 'nominal jurnal lama utuh');
  assert.equal(afterState.ledger[0].amount, total);
  assert.deepEqual(afterState.fixedAssets, before.fixedAssets);
  assert.deepEqual(afterState.suppliers, before.suppliers);
  assert.equal(afterState.baseInitialCash, before.baseInitialCash);
  assert.equal(afterState.stockLogs.length, before.stockLogs.length + 1, 'log lama tetap ada');
  assert.equal(afterState.activityLogs.length, before.activityLogs.length + 1);
  assert.deepEqual(afterState.orders.slice(1), before.orders, 'pesanan lama utuh');

  // Tamu melihat pesanannya lewat kode acak; tanpa kode hanya nomor.
  const withRef = (await view({ 'x-order-refs': ref })).state.orders.find((o) => o.id === id);
  assert.equal(withRef.total, total);
  const without = (await view()).state.orders.find((o) => o.id === id);
  assert.ok(!('total' in without));
});

test('kode pesanan tamu harus acak dan wajar', async () => {
  const pub = await view();
  const { state } = addOrder(pub.state, { clientRef: 'a' });
  assert.equal((await put(state, pub.etag)).status, 403);
});

test('poin & akun pelanggan hanya bisa dipakai pemiliknya', async () => {
  const pub = await view();
  const asBudi = (s) => {
    const n = structuredClone(s);
    const c = n.customers.find((x) => x.id === budi.id);
    Object.assign(c, { ...budi, pin: undefined });
    delete c.pin;
    delete c.phoneNormalized;
    return n;
  };
  // Tanpa token Budi: menyamar sebagai Budi dan memakai poinnya ditolak.
  const mallory = addOrder(asBudi(pub.state), { customer: budi.name, customerId: budi.id, discount: 2000 });
  mallory.state.customers.find((c) => c.id === budi.id).loyaltyPoints -= 20;
  assert.equal((await put(mallory.state, pub.etag)).status, 403);

  // Dengan token Budi: boleh.
  const tok = await customerToken(budi);
  const mine = await view({ 'x-customer-token': tok });
  const own = addOrder(mine.state, { customer: budi.name, customerId: budi.id, discount: 2000 });
  const c = own.state.customers.find((x) => x.id === budi.id);
  c.loyaltyPoints = c.loyaltyPoints - 20 + Math.floor(own.total / 1000);
  c.visits += 1;
  c.totalSpent += own.total;
  const res = await put(own.state, mine.etag, { 'x-customer-token': tok });
  assert.equal(res.status, 200, JSON.stringify(await res.clone().json()));
});

test('publik tetap tidak bisa menghapus pesanan atau jurnal', async () => {
  const pub = await view();
  const n = structuredClone(pub.state);
  n.orders.pop();
  assert.equal((await put(n, pub.etag)).status, 403);
  const m = structuredClone(pub.state);
  m.ledger.pop();
  assert.equal((await put(m, pub.etag)).status, 403);
});

test('pendaftaran akun memberi token pelanggan', async () => {
  const pub = await view();
  const n = structuredClone(pub.state);
  n.customers.unshift({
    id: 'cust_uji_token', name: 'UJI Token', username: 'uji.token', segment: 'Umum',
    phoneMasked: '0812-****-7777', phoneNormalized: '081200007777', pin: '2468', visits: 0, totalSpent: 0,
    loyaltyPoints: 50, privacyConsent: true, lastVisit: '-', isNewMember: true, welcomeDiscountUsed: false,
  });
  const res = await put(n, pub.etag);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.ok(body.customerToken, 'token dikirim setelah daftar');
  const me = (await view({ 'x-customer-token': body.customerToken })).state.customers.find((c) => c.id === 'cust_uji_token');
  assert.equal(me.name, 'UJI Token');
});
