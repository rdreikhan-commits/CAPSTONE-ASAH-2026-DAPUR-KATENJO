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
const DS_KEY = 'kunci-ds-uji-authz';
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
    env: {
      ...process.env, PORT: String(PORT), DATA_DIR: dataDir, AUTH_SECRET: 'rahasia-uji-authz', VERCEL: '', REGISTER_PER_HOUR: '50',
      DS_INGEST_KEY: DS_KEY,
    },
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

// ---------- 4. Hak peran atas pesanan, poin, PIN pegawai, dan prediksi ----------
/** Buka open bill (belum lunas) seperti Kasir POS; mengembalikan id pesanan dan menunya. */
async function openBill(token, customer = 'UJI Meja Open Bill') {
  const v = await view({ token });
  const n = structuredClone(v.s);
  const menu = n.menus.find((m) => m.stockMode !== 'ETALASE_BATCH' && (m.recipe || []).length && m.price >= 20000);
  const id = `ORD-${Math.max(104, ...n.orders.map((o) => Number(String(o.id).replace(/\D/g, '')) || 0)) + 1}`;
  n.orders.unshift({
    id, time: 'Baru saja', period: 'today', channel: 'POS Walk-in', customer, table: 'Meja 02',
    items: [{ menuId: menu.id, name: menu.name, qty: 2, price: menu.price }], subtotal: menu.price * 2, discount: 0,
    total: menu.price * 2, promoCode: 'NONE', payment: 'Open Bill (Belum Lunas)', paymentStatus: 'UNPAID', status: 'Baru', notes: '',
  });
  n.menus.find((m) => m.id === menu.id).soldCount += 2;
  for (const r of menu.recipe) n.ingredients.find((i) => i.id === r.ingId).usedGram += r.gram * 2;
  const r = await put(n, v.etag, { token });
  assert.equal(r.status, 200, await r.clone().text());
  return { id, menu };
}

const paidOrder = (s) => s.orders.find((o) => o.paymentStatus === 'PAID' && Array.isArray(o.items) && o.items.length);

test('Waiters dan Dapur hanya boleh mengubah status pesanan', async () => {
  for (const role of ['WAITERS', 'DAPUR']) {
    const tok = await staff(role);
    let v = await view({ token: tok });
    const target = paidOrder(v.s);
    const status = structuredClone(v.s);
    const o = status.orders.find((x) => x.id === target.id);
    o.status = o.status === 'Selesai' ? 'Diproses' : 'Selesai';
    assert.equal((await put(status, v.etag, { token: tok })).status, 200, `${role} ubah status`);

    v = await view({ token: tok });
    const total = structuredClone(v.s);
    total.orders.find((x) => x.id === target.id).total = 1;
    assert.equal((await put(total, v.etag, { token: tok })).status, 403, `${role} ubah total`);
    const hapus = structuredClone(v.s);
    hapus.orders = hapus.orders.filter((x) => x.id !== target.id);
    assert.equal((await put(hapus, v.etag, { token: tok })).status, 403, `${role} hapus pesanan`);
    const aneh = structuredClone(v.s);
    aneh.orders.find((x) => x.id === target.id).status = 'Dibatalkan';
    assert.equal((await put(aneh, v.etag, { token: tok })).status, 403, `${role} status tidak dikenal`);
  }
});

test('Kasir tidak boleh mengubah atau menghapus pesanan yang sudah lunas', async () => {
  const kasir = await staff('KASIR');
  const v = await view({ token: kasir });
  const target = paidOrder(v.s);
  const total = structuredClone(v.s);
  total.orders.find((x) => x.id === target.id).total = 1;
  assert.equal((await put(total, v.etag, { token: kasir })).status, 403, 'ubah total');
  const hapus = structuredClone(v.s);
  hapus.orders = hapus.orders.filter((x) => x.id !== target.id);
  assert.equal((await put(hapus, v.etag, { token: kasir })).status, 403, 'hapus');
  const owner = await staff('PEMILIK');
  const ov = await view({ token: owner });
  const koreksi = structuredClone(ov.s);
  koreksi.orders.find((x) => x.id === target.id).notes = 'Koreksi Pemilik';
  assert.equal((await put(koreksi, ov.etag, { token: owner })).status, 200, 'pemilik boleh koreksi');
});

test('Kasir tetap bisa menambah, melunasi, dan membatalkan open bill', async () => {
  const kasir = await staff('KASIR');
  const { id, menu } = await openBill(kasir);
  // Tambah 1 porsi (Edit Bill).
  let v = await view({ token: kasir });
  let n = structuredClone(v.s);
  let o = n.orders.find((x) => x.id === id);
  o.items[0].qty = 3;
  o.subtotal = menu.price * 3;
  o.total = menu.price * 3;
  n.menus.find((m) => m.id === menu.id).soldCount += 1;
  for (const r of menu.recipe) n.ingredients.find((i) => i.id === r.ingId).usedGram += r.gram;
  let r = await put(n, v.etag, { token: kasir });
  assert.equal(r.status, 200, await r.clone().text());

  // Total tidak sesuai item ditolak.
  v = await view({ token: kasir });
  n = structuredClone(v.s);
  n.orders.find((x) => x.id === id).total = 1000;
  assert.equal((await put(n, v.etag, { token: kasir })).status, 403, 'total palsu');
  // Diskon tanpa voucher ditolak.
  n = structuredClone(v.s);
  o = n.orders.find((x) => x.id === id);
  o.discount = 10000;
  o.total = o.subtotal - 10000;
  assert.equal((await put(n, v.etag, { token: kasir })).status, 403, 'diskon tanpa voucher');

  // Pelunasan tunai.
  n = structuredClone(v.s);
  o = n.orders.find((x) => x.id === id);
  o.paymentStatus = 'PAID';
  o.payment = 'Tunai / Cash';
  n.ledger.unshift({
    id: 'FIN-UJI-LUNAS', time: 'Baru saja', period: 'today', type: 'INCOME', category: 'Penjualan Offline',
    flowGroup: 'OPERASIONAL', desc: `Pelunasan Open Bill #${id}`, method: 'Tunai / Cash', amount: o.total,
  });
  r = await put(n, v.etag, { token: kasir });
  assert.equal(r.status, 200, await r.clone().text());

  // Open bill lain dibatalkan (dihapus, stok kembali).
  const second = await openBill(kasir, 'UJI Batal Bill');
  v = await view({ token: kasir });
  n = structuredClone(v.s);
  n.orders = n.orders.filter((x) => x.id !== second.id);
  n.menus.find((m) => m.id === second.menu.id).soldCount -= 2;
  for (const rr of second.menu.recipe) n.ingredients.find((i) => i.id === rr.ingId).usedGram -= rr.gram * 2;
  r = await put(n, v.etag, { token: kasir });
  assert.equal(r.status, 200, await r.clone().text());
});

test('Waiters dan Dapur tidak bisa mengisi poin pelanggan sesuka hati', async () => {
  for (const role of ['WAITERS', 'DAPUR']) {
    const tok = await staff(role);
    const v = await view({ token: tok });
    const pts = structuredClone(v.s);
    pts.customers[0].loyaltyPoints += 1000;
    assert.equal((await put(pts, v.etag, { token: tok })).status, 403, `${role} tambah poin`);
    const visits = structuredClone(v.s);
    visits.customers[0].visits += 5;
    visits.customers[0].totalSpent += 500000;
    assert.equal((await put(visits, v.etag, { token: tok })).status, 403, `${role} tambah kunjungan`);
    const welcome = structuredClone(v.s);
    const used = welcome.customers.find((c) => c.welcomeDiscountUsed);
    if (used) {
      used.welcomeDiscountUsed = false;
      assert.equal((await put(welcome, v.etag, { token: tok })).status, 403, `${role} aktifkan ulang diskon member`);
    }
  }
});

test('poin pelanggan tetap bertambah dari pesanan kasir yang lunas', async () => {
  const kasir = await staff('KASIR');
  const v = await view({ token: kasir });
  const cust = v.s.customers.find((c) => c.name && !/umum|tamu/i.test(c.name));
  const { n } = addOrders(v.s, { customer: cust.name });
  const c = n.customers.find((x) => x.id === cust.id);
  const total = n.orders[0].total;
  c.visits += 1;
  c.totalSpent += total;
  c.loyaltyPoints += Math.floor(total / 1000);
  const r = await put(n, v.etag, { token: kasir });
  assert.equal(r.status, 200, await r.clone().text());
});

/** Pesanan POS lunas buatan staf (bisa dipalsukan lewat `patch`), plus poin pelanggan bila ada. */
function posOrder(s, { customer, patch = {}, custom = null, points = true } = {}) {
  const n = structuredClone(s);
  const menu = n.menus.find((m) => m.stockMode !== 'ETALASE_BATCH' && (m.recipe || []).length && m.price >= 20000);
  const id = `ORD-${Math.max(104, ...n.orders.map((o) => Number(String(o.id).replace(/\D/g, '')) || 0)) + 1}`;
  const items = [{ menuId: menu.id, name: menu.name, qty: 1, price: menu.price }];
  if (custom) items.push(custom);
  const subtotal = items.reduce((t, it) => t + it.price * it.qty, 0);
  const order = {
    id, time: 'Baru saja', period: 'today', channel: 'POS Walk-in', customer: customer?.name || 'Pelanggan Walk-in',
    table: 'Meja 03', items, subtotal, discount: 0, total: subtotal, promoCode: 'NONE', payment: 'Tunai / Cash',
    paymentStatus: 'PAID', status: 'Diproses', notes: '', ...patch,
  };
  n.orders.unshift(order);
  n.menus.find((m) => m.id === menu.id).soldCount += 1;
  for (const r of menu.recipe) n.ingredients.find((i) => i.id === r.ingId).usedGram += r.gram;
  if (customer && points) {
    const c = n.customers.find((x) => x.id === customer.id);
    c.visits += 1;
    c.totalSpent += order.total;
    c.loyaltyPoints += Math.floor(order.total / 1000);
  }
  return { n, order };
}

const namedCustomer = (s) => s.customers.find((c) => c.name && !/umum|tamu|walk/i.test(c.name));

test('Waiters dan Dapur tidak boleh membuat pesanan baru (termasuk pesanan palsu untuk menaikkan poin)', async () => {
  for (const role of ['WAITERS', 'DAPUR']) {
    const tok = await staff(role);
    const v = await view({ token: tok });
    const cust = namedCustomer(v.s);
    const palsu = posOrder(v.s, { customer: cust, patch: { subtotal: 5000000, total: 5000000 } });
    palsu.n.customers.find((c) => c.id === cust.id).loyaltyPoints += 5000;
    assert.equal((await put(palsu.n, v.etag, { token: tok })).status, 403, `${role} pesanan palsu + poin`);
    const biasa = posOrder(v.s, {});
    assert.equal((await put(biasa.n, v.etag, { token: tok })).status, 403, `${role} pesanan baru biasa`);
  }
});

test('pesanan baru dari Kasir harus bernilai sah', async () => {
  const kasir = await staff('KASIR');
  const v = await view({ token: kasir });
  const cust = namedCustomer(v.s);
  const cases = {
    'total digelembungkan': (s) => posOrder(s, { customer: cust, patch: { total: 9000000 } }).n,
    'diskon tanpa voucher/poin': (s) => {
      const { n, order } = posOrder(s, { customer: cust, points: false });
      order.discount = 5000;
      order.total = order.subtotal - 5000;
      return n;
    },
    'menu tidak ada': (s) => posOrder(s, { custom: { menuId: 'menu_palsu', name: 'X', qty: 1, price: 1000 } }).n,
  };
  const murah = posOrder(v.s, { customer: cust });
  murah.order.items[0].price -= 1000;
  murah.order.subtotal -= 1000;
  murah.order.total -= 1000;
  assert.equal((await put(murah.n, v.etag, { token: kasir })).status, 403, 'harga di bawah menu');
  for (const [label, make] of Object.entries(cases)) {
    assert.equal((await put(make(v.s), v.etag, { token: kasir })).status, 403, label);
  }
});

test('Kasir tetap bisa transaksi POS dengan voucher, item custom, dan poin pelanggan', async () => {
  const kasir = await staff('KASIR');
  let v = await view({ token: kasir });
  const cust = namedCustomer(v.s);
  const promo = v.s.promos.find((p) => p.code === 'MAHASISWA20');
  // Voucher MAHASISWA20 + item custom berharga bebas.
  const { n, order } = posOrder(v.s, {
    customer: cust, points: false, custom: { menuId: 'custom_uji_1', name: 'Es Batu Tambahan', qty: 2, price: 3000 },
  });
  order.subtotal = order.items.reduce((t, it) => t + it.price * it.qty, 0);
  order.discount = Math.round((order.subtotal * promo.value) / 100);
  order.total = order.subtotal - order.discount;
  order.promoCode = 'MAHASISWA20';
  const p = n.promos.find((x) => x.code === 'MAHASISWA20');
  p.usageCount += 1;
  p.totalDiscountGiven += order.discount;
  const c = n.customers.find((x) => x.id === cust.id);
  c.visits += 1;
  c.totalSpent += order.total;
  c.loyaltyPoints += Math.floor(order.total / 1000);
  let r = await put(n, v.etag, { token: kasir });
  assert.equal(r.status, 200, await r.clone().text());

  // Bayar sebagian dengan 20 poin (Rp2.000): saldo berkurang 20 lalu bertambah poin pesanan.
  v = await view({ token: kasir });
  const second = posOrder(v.s, { customer: cust, points: false });
  second.order.discount = 2000;
  second.order.total = second.order.subtotal - 2000;
  const c2 = second.n.customers.find((x) => x.id === cust.id);
  c2.visits += 1;
  c2.totalSpent += second.order.total;
  c2.loyaltyPoints = c2.loyaltyPoints - 20 + Math.floor(second.order.total / 1000);
  r = await put(second.n, v.etag, { token: kasir });
  assert.equal(r.status, 200, await r.clone().text());
});

test('catatan aktivitas dan absensi pegawai lain tidak bisa diubah selain oleh Pemilik', async () => {
  const tok = await staff('WAITERS');
  const me = emp('WAITERS');
  const v = await view({ token: tok });
  const log = structuredClone(v.s);
  log.activityLogs[0].action = 'Diubah';
  assert.equal((await put(log, v.etag, { token: tok })).status, 403, 'ubah log');
  const other = v.s.attendances.find((a) => a.employeeId !== me.id);
  if (other) {
    const att = structuredClone(v.s);
    att.attendances.find((a) => a.id === other.id).checkOut = '23:59';
    assert.equal((await put(att, v.etag, { token: tok })).status, 403, 'absensi orang lain');
  }
  const mine = structuredClone(v.s);
  mine.attendances.unshift({
    id: 'att_uji_sendiri', employeeId: me.id, employeeName: me.name, roleLabel: me.roleLabel, date: '2026-12-19',
    checkIn: '08:00', status: 'Hadir', tasksDone: 0, tasksTotal: 0,
  });
  const r = await put(mine, v.etag, { token: tok });
  assert.equal(r.status, 200, await r.clone().text());
});

test('cek PIN pegawai lain hanya untuk Pemilik', async () => {
  const kasir = await staff('KASIR');
  const owner = await staff('PEMILIK');
  const waiter = emp('WAITERS');
  const self = emp('KASIR');
  const verify = (token, employeeId, pin) => call('/auth/verify-pin', { method: 'POST', body: { employeeId, pin }, token });
  assert.equal((await verify(kasir, waiter.id, waiter.pin)).status, 403, 'kasir cek PIN waiters');
  assert.equal((await verify(kasir, self.id, self.pin)).status, 200, 'kasir cek PIN sendiri');
  assert.equal((await verify(owner, waiter.id, waiter.pin)).status, 200, 'pemilik cek PIN waiters');
});

test('kirim prediksi hanya pipeline Data Science atau Pemilik; staf lain tetap bisa membaca', async () => {
  const body = {
    modelVersion: 'uji-authz',
    demandForecast: [{ menuId: 'm1', menuName: 'Uji', predictedQtyNext7d: 3, confidence: 0.5, trend: 'stabil' }],
  };
  const send = (opts) => call('/analytics/predictions', { method: 'POST', body, ...opts });
  assert.equal((await send({})).status, 401, 'tanpa login');
  for (const role of ['KASIR', 'WAITERS', 'DAPUR']) assert.equal((await send({ token: await staff(role) })).status, 403, role);
  assert.equal((await send({ headers: { 'x-ds-key': DS_KEY } })).status, 200, 'kunci DS');
  assert.equal((await send({ token: await staff('PEMILIK') })).status, 200, 'pemilik');
  assert.equal((await call('/analytics/predictions', { token: await staff('KASIR') })).status, 200, 'kasir baca');

  // Hasil prediksi juga tidak bisa diganti lewat PUT /state.
  const kasir = await staff('KASIR');
  const v = await view({ token: kasir });
  const n = structuredClone(v.s);
  n.dsInsights = { ...body, modelVersion: 'palsu' };
  assert.equal((await put(n, v.etag, { token: kasir })).status, 200);
  const after = await view({ token: await staff('PEMILIK') });
  assert.equal(after.s.dsInsights?.modelVersion, 'uji-authz');
});
