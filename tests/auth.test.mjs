import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInitialState } from '../server/defaultState.js';

// Server sungguhan di port acak dengan folder data sementara (data proyek tidak tersentuh).
const PORT = 3800 + Math.floor(Math.random() * 150);
const BASE = `http://localhost:${PORT}/api/v1`;
const dataDir = mkdtempSync(join(tmpdir(), 'katendjo-auth-'));
let server;

const seedEmployees = createInitialState().employees;
const pick = (role) => seedEmployees.find((e) => e.role === role && e.username);
const owner = pick('PEMILIK');
const kasir = pick('KASIR');
const dapur = pick('DAPUR');
const waiters = seedEmployees.filter((e) => e.role === 'WAITERS' && e.username);

// Simpan state wajib membawa versi (If-Match) seperti browser; bila tes tidak menyebutnya, ambil yang terbaru.
const withRev = async (path, method, token, headers) => {
  if (path !== '/state' || method !== 'PUT') return headers;
  if (Object.keys(headers).some((h) => h.toLowerCase() === 'if-match')) return headers;
  const r = await fetch(`${BASE}/state`, { headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { ...headers, 'if-match': r.headers.get('etag') };
};
const call = async (path, { method = 'GET', body, token, headers = {} } = {}) =>
  fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(await withRev(path, method, token, headers)),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
const login = async (emp, pin = emp.pin) => {
  const r = await call('/auth/login', { method: 'POST', body: { username: emp.username, pin } });
  return { status: r.status, body: await r.json() };
};
// Token per akun di-cache agar uji tidak menghabiskan batas laju login (20/menit per IP).
const tokens = new Map();
const tokenOf = async (emp) => {
  if (!tokens.has(emp.id)) tokens.set(emp.id, (await login(emp)).body.token);
  return tokens.get(emp.id);
};
const getState = async () => (await call('/state')).json();

before(async () => {
  server = spawn(process.execPath, ['server/index.js'], {
    env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, AUTH_SECRET: 'rahasia-uji', VERCEL: '' },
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

test('state yang dikirim ke browser tidak memuat PIN pegawai', async () => {
  const state = await getState();
  assert.ok(state.employees.length > 0);
  for (const e of state.employees) assert.equal('pin' in e, false, `${e.username} masih memuat pin`);
  assert.doesNotMatch(JSON.stringify(state.employees), /"pin"/);
});

test('login: PIN benar berhasil, salah atau username asing ditolak dengan pesan sama', async () => {
  const ok = await login(owner);
  assert.equal(ok.status, 200);
  assert.ok(ok.body.token);
  assert.equal('pin' in ok.body.employee, false);
  const bad = await login(kasir, '0000');
  const unknown = await login({ username: 'tidak.ada' }, '1234');
  assert.equal(bad.status, 401);
  assert.equal(unknown.status, 401);
  assert.equal(bad.body.error, unknown.body.error);
});

test('terlalu banyak PIN salah mengunci akun sementara', async () => {
  const target = waiters[1]; // akun khusus uji kunci, supaya akun lain tidak ikut terkunci
  let last;
  for (let i = 0; i < 6; i++) last = await login(target, '9999');
  assert.equal(last.status, 429);
  const blocked = await login(target); // PIN benar pun ditolak selama terkunci
  assert.equal(blocked.status, 429);
});

test('tanpa login: tidak bisa menghapus data, mengubah harga, atau reset', async () => {
  const state = await getState();
  const wipe = await call('/state', { method: 'PUT', body: { ...state, orders: [], ledger: [], customers: [] } });
  assert.equal(wipe.status, 403);
  const price = structuredClone(state);
  price.menus[0].price = 1;
  assert.equal((await call('/state', { method: 'PUT', body: price })).status, 403);
  assert.equal((await call('/reset', { method: 'POST' })).status, 401);
  assert.equal((await call('/uploads/menu-image', { method: 'POST', body: { dataUrl: 'data:image/png;base64,AAAA' } })).status, 401);
  assert.equal((await getState()).orders.length, state.orders.length);
});

test('tanpa login: pesanan self-order baru tetap bisa masuk (alur pelanggan)', async () => {
  const state = await getState();
  const next = structuredClone(state);
  next.orders.unshift({
    id: 'ORD-9001', channel: 'Mobile Self-Order', customer: 'Tamu Uji', table: 'Meja 01 (Lt. 1 Indoor)',
    items: [{ menuId: next.menus[0].id, name: next.menus[0].name, qty: 1, price: next.menus[0].price }],
    subtotal: next.menus[0].price, discount: 0, total: next.menus[0].price, paymentStatus: 'PAID', status: 'Baru',
  });
  next.ledger.unshift({ id: 'FIN-9001', type: 'INCOME', flowGroup: 'OPERASIONAL', category: 'Penjualan Aplikasi', amount: next.menus[0].price });
  next.menus[0].soldCount += 1;
  const res = await call('/state', { method: 'PUT', body: next, headers: { 'if-match': (await call('/state')).headers.get('etag') } });
  assert.equal(res.status, 200);
  // tapi pesanan itu tidak bisa dihapus lagi tanpa login
  const after2 = await getState();
  const removed = { ...after2, orders: after2.orders.filter((o) => o.id !== 'ORD-9001') };
  assert.equal((await call('/state', { method: 'PUT', body: removed })).status, 403);
});

test('dengan login staf: token palsu atau kedaluwarsa ditolak', async () => {
  const token = await tokenOf(kasir);
  const state = await getState();
  assert.equal((await call('/state', { method: 'PUT', body: state, token: token + 'x' })).status, 401);
  assert.equal((await call('/auth/me', { token: 'abc.def' })).status, 401);
  assert.equal((await call('/auth/me')).status, 401);
  assert.equal((await call('/auth/me', { token })).status, 200);
});

const putAs = async (emp, change) => {
  const token = await tokenOf(emp);
  // Browser staf mengambil state dengan tokennya (tampilan staf memuat gaji pegawai).
  const state = await (await call('/state', { token })).json();
  const next = structuredClone(state);
  change(next);
  return call('/state', { method: 'PUT', body: next, token });
};

test('hak akses per peran: Pemilik bebas, Kasir/Waiters/Dapur dibatasi sesuai modulnya', async () => {
  const price = (n) => (s) => { s.menus[0].price += n; };
  const staffPay = (s) => { s.employees[0].monthlySalary += 1; };
  const asset = (s) => { s.fixedAssets[0].cost += 1; };
  const setting = (s) => { s.settings.catatanUji = 'x'; };

  assert.equal((await putAs(owner, price(500))).status, 200, 'Pemilik ubah harga');
  assert.equal((await putAs(owner, staffPay)).status, 200, 'Pemilik ubah pegawai');

  assert.equal((await putAs(kasir, price(500))).status, 403, 'Kasir tidak boleh ubah harga menu');
  assert.equal((await putAs(kasir, staffPay)).status, 403, 'Kasir tidak boleh ubah data pegawai');
  assert.equal((await putAs(kasir, asset)).status, 403, 'Kasir tidak boleh ubah aset tetap');
  assert.equal((await putAs(kasir, setting)).status, 200, 'Kasir boleh ubah pengaturan');

  assert.equal((await putAs(dapur, price(500))).status, 200, 'Dapur mengelola menu');
  assert.equal((await putAs(dapur, staffPay)).status, 403);

  assert.equal((await putAs(waiters[0], (s) => { s.settings.catatanUji = 'waiters'; })).status, 403, 'Waiters tidak boleh ubah pengaturan');
  assert.equal((await putAs(waiters[0], price(1))).status, 403);
});

test('kasir boleh mencatat pengeluaran baru tetapi tidak mengubah/menghapus jurnal lama', async () => {
  const add = (s) => s.ledger.unshift({ id: 'FIN-9100', type: 'EXPENSE', flowGroup: 'OPERASIONAL', category: 'Operasional & Utilitas', amount: 14000 });
  assert.equal((await putAs(kasir, add)).status, 200);
  assert.equal((await putAs(kasir, (s) => { s.ledger[0].amount = 1; })).status, 403, 'ubah jurnal lama');
  assert.equal((await putAs(kasir, (s) => { s.ledger.pop(); })).status, 403, 'hapus jurnal lama');
  assert.equal((await putAs(owner, (s) => { s.ledger[s.ledger.length - 1].amount += 1; })).status, 200, 'Pemilik boleh');
});

test('fitur AI untuk staf dan chat pemilik terkunci dari pengunjung dan peran lain', async () => {
  assert.equal((await call('/ai/expense-classify', { method: 'POST', body: { desc: 'beli es batu' } })).status, 401);
  // AI Insight (Gemini/templat) sudah dihapus: pertanyaan bisnis lewat chat pemilik.
  assert.equal((await call('/ai/recommendations', { method: 'POST', token: await tokenOf(owner), body: { prompt: 'analisis penjualan' } })).status, 404);
  const history = await call('/ai/history', { token: await tokenOf(owner) });
  assert.doesNotMatch(history.headers.get('content-type') || '', /json/, 'riwayat AI tidak lagi dilayani sebagai API');
  assert.equal((await call('/chat/owner', { method: 'POST', token: await tokenOf(kasir), body: { message: 'halo' } })).status, 403);
  assert.equal((await call('/chat/owner', { method: 'POST', body: { message: 'halo' } })).status, 401);
  // PEMILIK cukup login, tanpa kunci tambahan: lolos otorisasi (di tes ini layanan AI tidak terpasang, jadi 503).
  const ownerChat = await call('/chat/owner', { method: 'POST', token: await tokenOf(owner), body: { message: 'halo' } });
  assert.ok(![401, 403].includes(ownerChat.status), `PEMILIK ditolak: ${ownerChat.status}`);
});

test('reset hanya untuk Pemilik', async () => {
  assert.equal((await call('/reset', { method: 'POST', token: await tokenOf(kasir) })).status, 403);
  const res = await call('/reset', { method: 'POST', token: await tokenOf(owner) });
  assert.equal(res.status, 200);
  assert.doesNotMatch(JSON.stringify((await res.json()).employees), /"pin"/);
});

test('verifikasi PIN untuk absensi dan penggantian PIN', async () => {
  const k = { body: { token: await tokenOf(kasir) } };
  const verify = (pin, token = k.body.token) =>
    call('/auth/verify-pin', { method: 'POST', token, body: { employeeId: kasir.id, pin } });
  assert.equal((await verify(kasir.pin)).status, 200);
  assert.equal((await verify('0001')).status, 422);
  assert.equal((await call('/auth/verify-pin', { method: 'POST', body: { employeeId: kasir.id, pin: kasir.pin } })).status, 401);

  // kasir tak boleh mengganti PIN orang lain, dan harus menyebut PIN lama untuk dirinya
  const change = (token, body) => call('/auth/pin', { method: 'PUT', token, body });
  assert.equal((await change(k.body.token, { employeeId: owner.id, newPin: '4321' })).status, 403);
  assert.equal((await change(k.body.token, { employeeId: kasir.id, newPin: '4321', currentPin: '0002' })).status, 422);
  assert.equal((await change(k.body.token, { employeeId: kasir.id, newPin: '12' , currentPin: kasir.pin})).status, 400);
  assert.equal((await change(k.body.token, { employeeId: kasir.id, newPin: '4321', currentPin: kasir.pin })).status, 200);
  assert.equal((await login(kasir, kasir.pin)).status, 401);
  assert.equal((await login(kasir, '4321')).status, 200);

  // Pemilik boleh mengatur ulang PIN siapa pun tanpa PIN lama
  const o = { body: { token: await tokenOf(owner) } };
  assert.equal((await change(o.body.token, { employeeId: kasir.id, newPin: '5555' })).status, 200);
  assert.equal((await login(kasir, '5555')).status, 200);
});

test('server menolak dua pegawai dengan username sama (400)', async () => {
  const res = await putAs(owner, (s) => {
    s.employees.push({ ...s.employees[0], id: 'emp_ganda', username: s.employees[1].username.toUpperCase() });
  });
  assert.equal(res.status, 400);
  assert.match(JSON.stringify(await res.json()), /username ganda/);
});
