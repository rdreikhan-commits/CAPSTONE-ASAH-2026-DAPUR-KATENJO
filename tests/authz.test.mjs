// Uji hak akses lanjutan dari audit: staf rendah tidak boleh mengubah akun pelanggan, pesanan hanya
// terlihat oleh pemiliknya (bukan lewat nama yang sama), dan diskon tidak bisa ditumpuk/dipakai ulang.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = 4900 + Math.floor(Math.random() * 300);
const BASE = `http://localhost:${PORT}/api/v1`;
const dataDir = mkdtempSync(join(tmpdir(), 'katendjo-authz-'));
copyFileSync('data/db.json', join(dataDir, 'db.json'));
const db = JSON.parse(readFileSync('data/db.json', 'utf8'));
const emp = (role) => db.employees.find((e) => e.role === role && e.pin);
let server;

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
const tokens = {};
const staff = async (role) => {
  if (!tokens[role]) {
    const e = emp(role);
    tokens[role] = (await (await call('/auth/login', { method: 'POST', body: { username: e.username, pin: e.pin } })).json()).token;
  }
  return tokens[role];
};
const view = async ({ token, headers = {} } = {}) => {
  const r = await call('/state', { token, headers });
  return { s: await r.json(), etag: r.headers.get('etag') };
};
const put = (s, etag, { token, headers = {} } = {}) =>
  call('/state', { method: 'PUT', body: s, token, headers: { 'if-match': etag, ...headers } });

let phoneSeq = 0;
/** Daftar akun pelanggan baru dari halaman publik; mengembalikan token dan id-nya. */
async function register(name) {
  const pub = await view();
  const n = structuredClone(pub.s);
  phoneSeq += 1;
  const id = `cust_authz_${phoneSeq}`;
  n.customers.unshift({
    id, name, username: `uji.authz${phoneSeq}`, segment: 'Umum', phoneMasked: '0812-****-000' + phoneSeq,
    phoneNormalized: `0812777700${String(phoneSeq).padStart(2, '0')}`, pin: '1357', visits: 0, totalSpent: 0,
    loyaltyPoints: 50, privacyConsent: true, lastVisit: '-', isNewMember: true, welcomeDiscountUsed: false,
  });
  const r = await put(n, pub.etag);
  assert.equal(r.status, 200, await r.clone().text());
  return { id, token: (await r.json()).customerToken };
}

/**
 * Tambahkan pesanan self-order ke state (seperti browser). `discounts` per pesanan:
 * { welcome, promo, points } dalam rupiah; `markWelcome` menandai diskon member terpakai.
 */
function addOrders(s, { customer, customerId, count = 1, promoCode = 'NONE', discounts = {}, markWelcome = false, pointsUsed = 0 }) {
  const n = structuredClone(s);
  const menu = n.menus.find((m) => m.stockMode !== 'ETALASE_BATCH' && (m.recipe || []).length && m.price >= 20000);
  const ids = n.orders.map((o) => Number(String(o.id).replace(/\D/g, '')) || 0);
  const fin = n.ledger.map((l) => Number(String(l.id).replace(/\D/g, '')) || 0);
  let totalAll = 0;
  let discountAll = 0;
  for (let k = 1; k <= count; k += 1) {
    const sub = menu.price;
    const disc = (discounts.welcome || 0) + (discounts.promo || 0) + (discounts.points || 0);
    const total = sub - disc;
    totalAll += total;
    discountAll += disc;
    const id = `ORD-${Math.max(104, ...ids) + k}`;
    n.orders.unshift({
      id, time: 'Baru saja', period: 'today', channel: 'Mobile Self-Order', customer,
      ...(customerId ? { customerId } : {}), table: 'Meja 01',
      items: [{ menuId: menu.id, name: menu.name, qty: 1, price: menu.price }],
      subtotal: sub, discount: disc, total, promoCode, payment: 'QRIS (Di Kasir)', paymentStatus: 'PAID', status: 'Baru', notes: '',
    });
    n.ledger.unshift({
      id: `FIN-${Math.max(301, ...fin) + k}`, time: 'Baru saja', period: 'today', category: 'Penjualan Aplikasi',
      flowGroup: 'OPERASIONAL', desc: `Pesanan #${id}`, method: 'QRIS', type: 'INCOME', amount: total,
    });
    n.menus.find((m) => m.id === menu.id).soldCount += 1;
    for (const r of menu.recipe) n.ingredients.find((i) => i.id === r.ingId).usedGram += r.gram;
  }
  if (promoCode !== 'NONE') {
    n.promos = n.promos.map((p) =>
      p.code === promoCode ? { ...p, usageCount: p.usageCount + count, totalDiscountGiven: p.totalDiscountGiven + discountAll } : p
    );
  }
  const c = n.customers.find((x) => x.id === customerId);
  if (c) {
    c.visits += count;
    c.totalSpent += totalAll;
    c.loyaltyPoints = c.loyaltyPoints - pointsUsed + Math.floor(totalAll / 1000);
    if (markWelcome) c.welcomeDiscountUsed = true;
    c.lastVisit = 'Baru saja';
  }
  return { n, menu };
}

before(async () => {
  server = spawn(process.execPath, ['server/index.js'], {
    env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, AUTH_SECRET: 'rahasia-uji-authz', VERCEL: '', REGISTER_PER_HOUR: '50' },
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

// ---------- 1. Hak staf atas akun pelanggan ----------
test('Waiters dan Dapur tidak boleh mengganti PIN atau identitas pelanggan', async () => {
  for (const role of ['WAITERS', 'DAPUR']) {
    const tok = await staff(role);
    const v = await view({ token: tok });
    const pinChange = structuredClone(v.s);
    pinChange.customers[0].pin = '9999';
    assert.equal((await put(pinChange, v.etag, { token: tok })).status, 403, `${role} ganti PIN`);
    const nameChange = structuredClone(v.s);
    nameChange.customers[0].name = 'Nama Palsu';
    assert.equal((await put(nameChange, v.etag, { token: tok })).status, 403, `${role} ganti nama`);
  }
  const victim = db.customers[0];
  assert.equal((await call('/customers/login', { method: 'POST', body: { identifier: victim.name, pin: '9999' } })).status, 401);
});

test('Kasir boleh mengubah data pelanggan tetapi PIN pelanggan lama hanya oleh Pemilik', async () => {
  const kasir = await staff('KASIR');
  let v = await view({ token: kasir });
  const edit = structuredClone(v.s);
  edit.customers[1].segment = 'Pelajar & Mahasiswa';
  assert.equal((await put(edit, v.etag, { token: kasir })).status, 200, 'kasir ubah segmen');
  v = await view({ token: kasir });
  const pin = structuredClone(v.s);
  pin.customers[1].pin = '8642';
  assert.equal((await put(pin, v.etag, { token: kasir })).status, 403, 'kasir ganti PIN');
  const owner = await staff('PEMILIK');
  v = await view({ token: owner });
  const ownerPin = structuredClone(v.s);
  ownerPin.customers[1].pin = '8642';
  assert.equal((await put(ownerPin, v.etag, { token: owner })).status, 200, 'pemilik ganti PIN');
});

test('Reset PIN pelanggan: hanya Pemilik/Kasir, PIN baru berlaku, login lama keluar', async () => {
  const me = await register('UJI Lupa PIN');
  // Satu pesanan supaya bisa dicek apakah token lama masih dikenali.
  const v = await view({ headers: { 'x-customer-token': me.token } });
  const { n } = addOrders(v.s, { customer: 'UJI Lupa PIN', customerId: me.id });
  assert.equal((await put(n, v.etag, { headers: { 'x-customer-token': me.token } })).status, 200);
  const ownOrders = async (token) =>
    (await view({ headers: { 'x-customer-token': token } })).s.orders.filter((o) => Array.isArray(o.items)).length;
  assert.equal(await ownOrders(me.token), 1, 'sebelum reset');

  const reset = (token, id = me.id, newPin = '2468') =>
    call(`/customers/${id}/pin`, { method: 'PUT', body: { newPin }, token });
  assert.equal((await reset(null)).status, 401, 'tanpa login');
  for (const role of ['WAITERS', 'DAPUR']) assert.equal((await reset(await staff(role))).status, 403, role);
  const kasir = await staff('KASIR');
  assert.equal((await reset(kasir, me.id, '12a4')).status, 400, 'PIN bukan 4 angka');
  assert.equal((await reset(kasir, 'cust_tidak_ada')).status, 404, 'pelanggan tidak ada');
  assert.equal((await reset(kasir)).status, 200, 'kasir reset');

  assert.equal(await ownOrders(me.token), 0, 'token lama tidak berlaku lagi');
  const login = (pin) => call('/customers/login', { method: 'POST', body: { identifier: 'UJI Lupa PIN', pin } });
  assert.equal((await login('1357')).status, 401, 'PIN lama ditolak');
  const ok = await login('2468');
  assert.equal(ok.status, 200, 'PIN baru diterima');
  assert.equal(await ownOrders((await ok.json()).token), 1, 'login baru melihat pesanannya');
  assert.equal((await reset(await staff('PEMILIK'), me.id, '9753')).status, 200, 'pemilik reset');
});

// ---------- 2. Kepemilikan pesanan ----------
test('akun baru dengan nama sama tidak melihat pesanan orang lain', async () => {
  const victimOrder = db.orders.find((o) => o.customer && Array.isArray(o.items));
  const { token } = await register(victimOrder.customer);
  const { s } = await view({ headers: { 'x-customer-token': token } });
  const full = s.orders.filter((o) => Array.isArray(o.items));
  assert.deepEqual(full.map((o) => o.id), [], 'tidak ada pesanan lengkap orang lain');
});

test('pesanan pelanggan yang login terlihat lewat akunnya di perangkat lain', async () => {
  const me = await register('UJI Pemilik Pesanan');
  const v = await view({ headers: { 'x-customer-token': me.token } });
  const { n } = addOrders(v.s, { customer: 'UJI Pemilik Pesanan', customerId: me.id });
  const r = await put(n, v.etag, { headers: { 'x-customer-token': me.token } });
  assert.equal(r.status, 200, await r.clone().text());
  // "Perangkat lain": tanpa kode pesanan (x-order-refs), hanya token akun.
  const { s } = await view({ headers: { 'x-customer-token': me.token } });
  assert.equal(s.orders.filter((o) => Array.isArray(o.items)).length, 1);
});

test('pesanan tidak boleh diatasnamakan akun pelanggan lain', async () => {
  const me = await register('UJI Penyusup');
  const v = await view({ headers: { 'x-customer-token': me.token } });
  const { n } = addOrders(v.s, { customer: 'UJI Penyusup', customerId: db.customers[0].id });
  assert.equal((await put(n, v.etag, { headers: { 'x-customer-token': me.token } })).status, 403);
});

// ---------- 3. Diskon & poin ----------
test('diskon member tidak bisa dipakai di dua pesanan dalam satu kiriman', async () => {
  const me = await register('UJI Ganda');
  const v = await view({ headers: { 'x-customer-token': me.token } });
  const menu = v.s.menus.find((m) => m.stockMode !== 'ETALASE_BATCH' && (m.recipe || []).length && m.price >= 20000);
  const d = Math.round(menu.price * 0.2);
  const { n } = addOrders(v.s, { customer: 'UJI Ganda', customerId: me.id, count: 2, discounts: { welcome: d }, markWelcome: true });
  assert.equal((await put(n, v.etag, { headers: { 'x-customer-token': me.token } })).status, 403);
});

test('dua pesanan tamu tanpa diskon dalam satu kiriman tetap diterima', async () => {
  const v = await view();
  const { n } = addOrders(v.s, { customer: 'UJI Tamu Ganda', count: 2 });
  const r = await put(n, v.etag);
  assert.equal(r.status, 200, await r.clone().text());
});

test('diskon member baru tidak bisa digabung dengan promo', async () => {
  const me = await register('UJI Tumpuk');
  const v = await view({ headers: { 'x-customer-token': me.token } });
  const menu = v.s.menus.find((m) => m.stockMode !== 'ETALASE_BATCH' && (m.recipe || []).length && m.price >= 20000);
  const d = Math.round(menu.price * 0.2);
  const { n } = addOrders(v.s, {
    customer: 'UJI Tumpuk', customerId: me.id, promoCode: 'MAHASISWA20', discounts: { welcome: d, promo: d }, markWelcome: true,
  });
  assert.equal((await put(n, v.etag, { headers: { 'x-customer-token': me.token } })).status, 403);
});

test('diskon member harus ditandai terpakai, dan sah bila ditandai', async () => {
  const me = await register('UJI Member Sah');
  let v = await view({ headers: { 'x-customer-token': me.token } });
  const menu = v.s.menus.find((m) => m.stockMode !== 'ETALASE_BATCH' && (m.recipe || []).length && m.price >= 20000);
  const d = Math.round(menu.price * 0.2);
  const tanpaTanda = addOrders(v.s, { customer: 'UJI Member Sah', customerId: me.id, discounts: { welcome: d } }).n;
  assert.equal((await put(tanpaTanda, v.etag, { headers: { 'x-customer-token': me.token } })).status, 403, 'tanpa tanda');
  const sah = addOrders(v.s, { customer: 'UJI Member Sah', customerId: me.id, discounts: { welcome: d }, markWelcome: true }).n;
  const r = await put(sah, v.etag, { headers: { 'x-customer-token': me.token } });
  assert.equal(r.status, 200, await r.clone().text());
});

test('poin yang dipakai harus mengurangi saldo', async () => {
  const me = await register('UJI Poin');
  const v = await view({ headers: { 'x-customer-token': me.token } });
  // Pakai 50 poin (Rp5.000) tetapi saldo tidak dikurangi.
  const curang = addOrders(v.s, { customer: 'UJI Poin', customerId: me.id, discounts: { points: 5000 }, pointsUsed: 0 }).n;
  assert.equal((await put(curang, v.etag, { headers: { 'x-customer-token': me.token } })).status, 403, 'saldo tidak berkurang');
  const sah = addOrders(v.s, { customer: 'UJI Poin', customerId: me.id, discounts: { points: 5000 }, pointsUsed: 50 }).n;
  const r = await put(sah, v.etag, { headers: { 'x-customer-token': me.token } });
  assert.equal(r.status, 200, await r.clone().text());
});
