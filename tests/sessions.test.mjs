// Uji PIN bawaan, PIN pegawai baru, dan pencabutan sesi (logout / ganti PIN).
import test, { before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInitialState } from '../server/defaultState.js';

const seed = createInitialState();
const owner = seed.employees.find((e) => e.role === 'PEMILIK' && e.username);
const kasir = seed.employees.find((e) => e.role === 'KASIR' && e.username);
const budi = seed.customers.find((c) => c.id === 'cust_4');

function startServer(extraEnv = {}) {
  const port = 4100 + Math.floor(Math.random() * 400);
  const dataDir = mkdtempSync(join(tmpdir(), 'katendjo-sesi-'));
  const proc = spawn(process.execPath, ['server/index.js'], {
    env: { ...process.env, PORT: String(port), DATA_DIR: dataDir, AUTH_SECRET: 'rahasia-uji-sesi', VERCEL: '', REQUIRE_PIN_CHANGE: '', ...extraEnv },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const ready = new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('server tidak naik')), 15000);
    proc.stdout.on('data', (d) => String(d).includes('running at') && (clearTimeout(t), resolve()));
    proc.on('exit', (c) => reject(new Error(`server berhenti (${c})`)));
  });
  const base = `http://localhost:${port}/api/v1`;
  const call = (path, { method = 'GET', body, token, headers = {} } = {}) =>
    fetch(`${base}${path}`, {
      method,
      headers: {
        ...(body ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  const login = async (emp, pin = emp.pin) => {
    const r = await call('/auth/login', { method: 'POST', body: { username: emp.username, pin } });
    return { status: r.status, body: await r.json() };
  };
  const stop = () => {
    proc.kill();
    rmSync(dataDir, { recursive: true, force: true });
  };
  return { ready, call, login, stop };
}

describe('mode demo (tanpa REQUIRE_PIN_CHANGE)', () => {
  let s;
  before(async () => {
    s = startServer();
    await s.ready;
  });
  after(() => s.stop());

  test('login dengan PIN bawaan memberi tanda mustChangePin, tapi tetap bisa dipakai', async () => {
    const { status, body } = await s.login(kasir);
    assert.equal(status, 200);
    assert.equal(body.mustChangePin, true);
    assert.equal(body.pinChangeRequired, false);
    const st = await s.call('/state', { token: body.token });
    assert.equal(st.status, 200);
    assert.ok((await st.json()).orders.every((o) => Array.isArray(o.items)), 'data lengkap untuk staf');
  });

  test('logout mencabut token di server', async () => {
    const { body } = await s.login(owner);
    assert.equal((await s.call('/auth/me', { token: body.token })).status, 200);
    const out = await s.call('/auth/logout', { method: 'POST', token: body.token, body: {} }); // sama seperti browser
    assert.equal(out.status, 200);
    assert.equal((await s.call('/auth/me', { token: body.token })).status, 401, 'token lama tidak berlaku lagi');
    const again = await s.login(owner);
    assert.equal((await s.call('/auth/me', { token: again.body.token })).status, 200, 'login baru tetap jalan');
  });

  test('ganti PIN mengeluarkan sesi lama; yang mengganti PIN sendiri mendapat token baru', async () => {
    const a = await s.login(kasir);
    const b = await s.login(kasir);
    const r = await s.call('/auth/pin', {
      method: 'PUT',
      token: a.body.token,
      body: { employeeId: kasir.id, currentPin: kasir.pin, newPin: '7391' },
    });
    assert.equal(r.status, 200);
    const fresh = (await r.json()).token;
    assert.ok(fresh, 'token baru dikirim');
    assert.equal((await s.call('/auth/me', { token: b.body.token })).status, 401, 'perangkat lain keluar');
    assert.equal((await s.call('/auth/me', { token: a.body.token })).status, 401, 'token lama keluar');
    assert.equal((await s.call('/auth/me', { token: fresh })).status, 200);
    const now = await s.login(kasir, '7391');
    assert.equal(now.status, 200);
    assert.equal(now.body.mustChangePin, false, 'PIN baru bukan PIN bawaan');
  });

  test('PIN baru tidak boleh sama dengan PIN bawaan', async () => {
    const { body } = await s.login(owner);
    const r = await s.call('/auth/pin', {
      method: 'PUT',
      token: body.token,
      body: { employeeId: owner.id, currentPin: owner.pin, newPin: owner.pin },
    });
    assert.equal(r.status, 422);
  });

  test('PIN tidak bisa dipasang untuk pegawai yang belum ada di data', async () => {
    const { body } = await s.login(owner);
    const r = await s.call('/auth/pin', { method: 'PUT', token: body.token, body: { employeeId: 'emp_tidak_ada', newPin: '4821' } });
    assert.equal(r.status, 404);
  });

  test('logout pelanggan mencabut token pelanggan', async () => {
    const r = await s.call('/customers/login', { method: 'POST', body: { identifier: budi.username, pin: budi.pin } });
    const token = (await r.json()).token;
    const mine = async () => (await (await s.call('/state', { headers: { 'x-customer-token': token } })).json()).customers.find((c) => c.id === budi.id);
    assert.ok((await mine()).name, 'sebelum logout akun sendiri terlihat');
    const out = await s.call('/customers/logout', { method: 'POST', body: {}, headers: { 'x-customer-token': token } });
    assert.equal(out.status, 200);
    assert.equal((await mine()).name, '', 'setelah logout token tidak berlaku');
  });
});

describe('mode produksi (REQUIRE_PIN_CHANGE=1)', () => {
  let s;
  before(async () => {
    s = startServer({ REQUIRE_PIN_CHANGE: '1' });
    await s.ready;
  });
  after(() => s.stop());

  test('PIN bawaan hanya boleh dipakai untuk mengganti PIN', async () => {
    const { status, body } = await s.login(kasir);
    assert.equal(status, 200);
    assert.equal(body.pinChangeRequired, true);
    const st = await s.call('/state', { token: body.token });
    assert.equal(st.status, 403);
    assert.equal((await st.json()).code, 'PIN_CHANGE_REQUIRED');
    assert.equal((await s.call('/auth/me', { token: body.token })).status, 200, 'profil tetap bisa dibaca');
    const r = await s.call('/auth/pin', {
      method: 'PUT',
      token: body.token,
      body: { employeeId: kasir.id, currentPin: kasir.pin, newPin: '6182' },
    });
    assert.equal(r.status, 200);
    const fresh = (await r.json()).token;
    assert.equal((await s.call('/state', { token: fresh })).status, 200, 'setelah ganti PIN akses normal');
  });
});
