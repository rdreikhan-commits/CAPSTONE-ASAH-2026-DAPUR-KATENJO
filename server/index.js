import express from 'express';
import cors from 'cors';
import fs from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile, spawn } from 'node:child_process';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { createInitialState } from './defaultState.js';
import { createStore } from './store.js';
import { createRateLimiter } from './rateLimit.js';
import {
  checkAnonymousChange,
  checkRoleChange,
  checkStateIntegrity,
  keepServerOwned,
  revMatches,
  stateRev,
  stripEmployeePins,
} from './stateRules.js';
import {
  TOKEN_TTL_MS,
  createLoginGuard,
  hashPin,
  signToken,
  verifyPin,
  verifyToken,
} from './auth.js';
import {
  askChatbot,
  classifyExpense,
  computeDataSciencePredictions,
  generateFinancialNarrative,
  getMenuRecommendations,
} from './aiService.js';
import {
  checkAnonymousValues,
  checkCustomerIntegrity,
  extractCustomerPins,
  findCustomerCandidates,
  mergePublicSubmission,
  parseOrderRefs,
  publicState,
  restoreHiddenFields,
} from './publicGuard.js';
import {
  customerChatSchema,
  customerLoginSchema,
  customerPinResetSchema,
  dsPredictionSchema,
  expenseClassifySchema,
  financeNarrativeSchema,
  menuRecommendationSchema,
  loginSchema,
  ownerChatSchema,
  pinChangeSchema,
  stateSchema,
  uploadImageSchema,
  validateBody,
  verifyPinSchema,
} from './validators.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
// Muat .env bila ada (variabel yang sudah di-export tetap menang)
try {
  process.loadEnvFile(path.join(ROOT_DIR, '.env'));
} catch (err) {
  if (err.code !== 'ENOENT') console.warn('[env] gagal membaca .env:', err.message);
}
const IS_VERCEL = Boolean(process.env.VERCEL);
const SEED_DB_FILE = path.join(ROOT_DIR, 'data', 'db.json');
// DATA_DIR memisahkan data produksi dari folder kode
const DATA_DIR = IS_VERCEL
  ? path.join('/tmp', 'dapoer-katendjo-data')
  : process.env.DATA_DIR || path.join(ROOT_DIR, 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const isDev = process.argv.includes('--dev');
// Mode dev selalu 3001 karena proxy Vite mengarah ke sana (PORT di .env hanya untuk `npm start`)
const API_PORT = isDev ? 3001 : Number(process.env.PORT || 3500);

async function createSeed() {
  if (IS_VERCEL) {
    try {
      return JSON.parse(await fs.readFile(SEED_DB_FILE, 'utf-8'));
    } catch {
      // fallback ke createInitialState()
    }
  }
  return createInitialState();
}

const { load: loadRawDb, save: saveDb } = createStore(DB_FILE, createSeed);

// ================= Akun staf & sesi =================
// PIN tidak pernah disimpan di state (yang dikirim ke browser). PIN hidup sebagai hash scrypt di
// accounts.json. Data lama/seed yang masih memuat `pin` bertext biasa dimigrasi otomatis saat dibaca.
const { load: loadAccounts, save: saveAccounts } = createStore(path.join(DATA_DIR, 'accounts.json'), async () => {
  const seed = createInitialState();
  const staff = {};
  for (const emp of seed.employees || []) {
    if (emp?.id && emp.pin) {
      staff[emp.id] = { pinHash: hashPin(String(emp.pin)) };
    }
  }
  const customers = {};
  for (const cust of seed.customers || []) {
    if (cust?.id && cust.pin) {
      customers[cust.id] = { pinHash: hashPin(String(cust.pin)) };
    }
  }
  return { staff, customers };
});
const AUTH_SECRET = process.env.AUTH_SECRET || randomBytes(32).toString('hex');
if (!process.env.AUTH_SECRET) {
  console.warn('[auth] AUTH_SECRET belum diatur: sesi login hilang setiap server dimulai ulang. Atur di .env / Vercel.');
}
// PIN bawaan dari data awal (README memuatnya untuk akun demo). Login dengan PIN ini ditandai, dan
// bila REQUIRE_PIN_CHANGE=1 (instalasi sungguhan, lihat deploy/install.sh) staf wajib menggantinya dulu.
const REQUIRE_PIN_CHANGE = ['1', 'true', 'yes'].includes(String(process.env.REQUIRE_PIN_CHANGE || '').toLowerCase());
const SEED_STAFF_PINS = new Map();
function rememberSeedPins(employees) {
  for (const e of employees || []) {
    if (!e?.id || !e.pin) continue;
    if (!SEED_STAFF_PINS.has(e.id)) SEED_STAFF_PINS.set(e.id, new Set());
    SEED_STAFF_PINS.get(e.id).add(String(e.pin));
  }
}
rememberSeedPins(createInitialState().employees);
try {
  rememberSeedPins(JSON.parse(await fs.readFile(SEED_DB_FILE, 'utf-8')).employees);
} catch {
  // data/db.json tidak ada: cukup PIN dari defaultState
}
const isSeedPin = (employeeId, pin) => Boolean(SEED_STAFF_PINS.get(employeeId)?.has(String(pin)));
// Rute yang tetap boleh dipakai staf yang masih wajib mengganti PIN bawaan.
const PIN_CHANGE_ROUTES = new Set(['GET /v1/auth/me', 'PUT /v1/auth/pin', 'POST /v1/auth/logout']);
const DUMMY_PIN_HASH = hashPin('0000'); // pembanding semu agar waktu respons tidak membocorkan username
const loginGuard = createLoginGuard();

let migrating = null;
async function ensureDb() {
  const state = await loadRawDb();
  const staffPins = Array.isArray(state.employees) && state.employees.some((e) => 'pin' in e);
  const customerPins = Array.isArray(state.customers) && state.customers.some((c) => 'pin' in c);
  if (!staffPins && !customerPins) return state;
  if (!migrating) {
    migrating = (async () => {
      const accounts = await loadAccounts();
      let changed = false;
      for (const emp of state.employees || []) {
        if ('pin' in emp && !accounts.staff[emp.id]) {
          accounts.staff[emp.id] = { pinHash: hashPin(String(emp.pin || '1234')) };
          changed = true;
        }
      }
      // PIN pelanggan juga dipindah ke hash; state yang dikirim ke browser tidak pernah memuatnya.
      const { state: noCustomerPins, pins } = extractCustomerPins(state);
      accounts.customers ||= {};
      for (const [id, pin] of pins) {
        if (!accounts.customers[id]) {
          accounts.customers[id] = { pinHash: hashPin(pin) };
          changed = true;
        }
      }
      if (changed) await saveAccounts(accounts);
      const clean = stripEmployeePins(noCustomerPins);
      await saveDb(clean);
      return clean;
    })().finally(() => {
      migrating = null;
    });
  }
  return migrating;
}

const app = express();
app.disable('x-powered-by');
// Header keamanan untuk semua respons dari server ini (API, /uploads, dan halaman saat dijalankan
// tanpa Vercel). Di Vercel halaman disajikan CDN, jadi header yang sama juga ada di vercel.json.
const SECURITY_HEADERS = {
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https:",
    "connect-src 'self' https:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; '),
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};
app.use((_req, res, next) => {
  res.set(SECURITY_HEADERS);
  next();
});
// Di balik proxy (Vercel, Nginx) IP asli ada di X-Forwarded-For. Tanpa ini semua pengguna berbagi satu
// IP, sehingga batas login & chat berlaku bersama dan akun Pemilik mudah dikunci orang lain.
if (IS_VERCEL || process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || 1);
const allowedOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map((o) => o.trim())
  : true;
app.use(cors({ origin: allowedOrigins, credentials: true, exposedHeaders: ['ETag'] }));
app.use(express.json({ limit: '6mb' }));

// Token (bila ada) diperiksa untuk semua rute API. Tanpa token = pengunjung/pelanggan.
// Token yang rusak atau kedaluwarsa ditolak 401 supaya klien tahu harus masuk lagi.
app.use('/api', async (req, res, next) => {
  const header = req.get('Authorization');
  if (!header) return next();
  try {
    const payload = verifyToken(header.replace(/^Bearer\s+/i, ''), AUTH_SECRET);
    const state = payload ? await ensureDb() : null;
    const emp = payload && state.employees.find((e) => e.id === payload.sub);
    const accounts = emp ? await loadAccounts() : null;
    // Token yang sudah logout atau dibuat sebelum PIN diganti (versi sesi berbeda) tidak berlaku lagi.
    const revoked = accounts && (isRevoked(accounts, payload) || (payload.sv ?? 0) !== (accounts.staff[emp.id]?.sv ?? 0));
    if (!emp || emp.status !== 'Aktif' || revoked) {
      return res
        .status(401)
        .json({ ok: false, error: 'Sesi login tidak valid atau sudah berakhir. Silakan masuk lagi.' });
    }
    req.user = { id: emp.id, name: emp.name, role: emp.role };
    req.tokenPayload = payload;
    if (REQUIRE_PIN_CHANGE && payload.pc && !PIN_CHANGE_ROUTES.has(`${req.method} ${req.path}`)) {
      return res.status(403).json({
        ok: false,
        code: 'PIN_CHANGE_REQUIRED',
        error: 'PIN Anda masih PIN bawaan. Ganti PIN dulu sebelum memakai aplikasi.',
      });
    }
    next();
  } catch (err) {
    next(err);
  }
});

/** Token dicabut lewat logout (daftar jti di accounts.json sampai token itu kedaluwarsa). */
function isRevoked(accounts, payload) {
  return Boolean(payload?.jti && accounts.revoked?.[payload.jti]);
}
async function revokeToken(payload) {
  if (!payload?.jti) return;
  const accounts = await loadAccounts();
  const nowSec = Math.floor(Date.now() / 1000);
  const kept = {};
  for (const [jti, exp] of Object.entries(accounts.revoked || {})) if (exp > nowSec) kept[jti] = exp;
  kept[payload.jti] = payload.exp;
  accounts.revoked = kept;
  await saveAccounts(accounts);
}

// Pipeline Data Science memakai header x-ds-key (DS_INGEST_KEY): boleh membaca data lengkap & kirim prediksi.
function hasDsKey(req) {
  const expected = process.env.DS_INGEST_KEY || '';
  const a = Buffer.from(String(req.get('x-ds-key') || ''));
  const b = Buffer.from(expected);
  return Boolean(expected) && a.length === b.length && timingSafeEqual(a, b);
}

// Pelanggan yang login membawa token sendiri (x-customer-token), terpisah dari token staf.
const CUSTOMER_ROLE = 'PELANGGAN';
// Versi sesi pelanggan (sv) naik setiap PIN direset, jadi login lama di perangkat lain ikut keluar.
function customerTokenFor(customer, accounts = {}) {
  const sv = accounts.customers?.[customer.id]?.sv ?? 0;
  return signToken({ sub: customer.id, role: CUSTOMER_ROLE, sv }, AUTH_SECRET);
}
function viewerOf(req, state, accounts) {
  const payload = verifyToken(String(req.get('x-customer-token') || ''), AUTH_SECRET);
  if (!payload || payload.role !== CUSTOMER_ROLE || isRevoked(accounts, payload)) return null;
  if ((payload.sv ?? 0) !== (accounts.customers?.[payload.sub]?.sv ?? 0)) return null;
  return (state.customers || []).find((c) => c.id === payload.sub) || null;
}
/** Siapa yang melihat data: staf/DS (lengkap), pelanggan yang login, atau tamu dengan kode pesanannya. */
async function viewOptions(req, state) {
  const accounts = req.get('x-customer-token') ? await loadAccounts() : {};
  return {
    isStaff: Boolean(req.user) || hasDsKey(req),
    viewer: viewerOf(req, state, accounts),
    orderRefs: parseOrderRefs(req.get('x-order-refs')),
  };
}

function requireStaff(req, res, next) {
  if (!req.user) return res.status(401).json({ ok: false, error: 'Perlu login staf.' });
  next();
}
function requireOwner(req, res, next) {
  if (!req.user) return res.status(401).json({ ok: false, error: 'Perlu login staf.' });
  if (req.user.role !== 'PEMILIK') {
    return res.status(403).json({ ok: false, error: 'Hanya Pemilik yang boleh melakukan ini.' });
  }
  next();
}
app.use('/uploads', express.static(UPLOADS_DIR));

// ================= API v1 ROUTER (Konvensi RESTful /api/v1/resource) =================
const v1 = express.Router();

const loginRateLimit = createRateLimiter({
  windowMs: 60_000,
  max: 20,
  message: 'Terlalu banyak percobaan masuk. Coba lagi sebentar.',
});

function staffTokenFor(emp, accounts, defaultPin = false) {
  const sv = accounts.staff[emp.id]?.sv ?? 0;
  return signToken({ sub: emp.id, role: emp.role, sv, ...(defaultPin ? { pc: true } : {}) }, AUTH_SECRET);
}

v1.post('/auth/login', loginRateLimit, validateBody(loginSchema), async (req, res, next) => {
  try {
    const q = req.body.username.trim().toLowerCase();
    const key = `${req.ip}|${q}`;
    const locked = loginGuard.lockedFor(key);
    if (locked) {
      res.set('Retry-After', String(locked));
      return res.status(429).json({
        ok: false,
        error: `Terlalu banyak percobaan gagal. Coba lagi dalam ${locked} detik.`,
      });
    }
    const state = await ensureDb();
    const accounts = await loadAccounts();
    const emp = state.employees.find(
      (e) => (e.username || '').toLowerCase() === q || e.name.toLowerCase() === q
    );
    const stored = emp && accounts.staff[emp.id]?.pinHash;
    const pinOk = await verifyPin(req.body.pin, stored || DUMMY_PIN_HASH);
    if (!emp || !stored || !pinOk) {
      loginGuard.fail(key);
      return res.status(401).json({
        ok: false,
        error: 'Username atau PIN tidak sesuai. Periksa kembali akun manajemen Anda.',
      });
    }
    if (emp.status !== 'Aktif') {
      return res
        .status(403)
        .json({ ok: false, error: `Akun "${emp.name}" sedang berstatus Libur / Nonaktif.` });
    }
    loginGuard.succeed(key);
    const mustChangePin = isSeedPin(emp.id, req.body.pin);
    const token = staffTokenFor(emp, accounts, mustChangePin);
    res.json({
      ok: true,
      token,
      expiresAt: Date.now() + TOKEN_TTL_MS,
      employee: emp,
      mustChangePin,
      pinChangeRequired: mustChangePin && REQUIRE_PIN_CHANGE,
    });
  } catch (err) {
    next(err);
  }
});

v1.get('/auth/me', requireStaff, async (req, res, next) => {
  try {
    const state = await ensureDb();
    res.json({ ok: true, employee: state.employees.find((e) => e.id === req.user.id) });
  } catch (err) {
    next(err);
  }
});

// Verifikasi PIN pegawai (absensi masuk/pulang) tanpa PIN pernah dikirim ke browser.
v1.post('/auth/verify-pin', requireStaff, loginRateLimit, validateBody(verifyPinSchema), async (req, res, next) => {
  try {
    // Absensi dengan bantuan Pemilik: hanya Pemilik yang boleh memeriksa PIN pegawai lain.
    if (req.user.role !== 'PEMILIK' && req.body.employeeId !== req.user.id) {
      return res.status(403).json({ ok: false, error: 'Hanya Pemilik yang boleh memeriksa PIN pegawai lain.' });
    }
    const key = `${req.ip}|verify:${req.body.employeeId}`;
    const locked = loginGuard.lockedFor(key);
    if (locked) {
      return res.status(429).json({ ok: false, error: `Terlalu banyak percobaan gagal. Coba lagi dalam ${locked} detik.` });
    }
    const accounts = await loadAccounts();
    const stored = accounts.staff[req.body.employeeId]?.pinHash;
    const ok = await verifyPin(req.body.pin, stored || DUMMY_PIN_HASH);
    if (!stored || !ok) {
      loginGuard.fail(key);
      return res.status(422).json({ ok: false, error: 'PIN salah.' });
    }
    loginGuard.succeed(key);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Atur/ganti PIN: Pemilik boleh untuk siapa saja; pegawai lain hanya untuk dirinya dengan PIN lama.
v1.put('/auth/pin', requireStaff, validateBody(pinChangeSchema), async (req, res, next) => {
  try {
    const { employeeId, newPin, currentPin } = req.body;
    const state = await ensureDb();
    const target = state.employees.find((e) => e.id === employeeId);
    // Tanpa ini PIN bisa tersimpan untuk ID yang belum/tidak ada (mis. pegawai baru yang gagal tersimpan).
    if (!target) return res.status(404).json({ ok: false, error: 'Pegawai tidak ditemukan. Simpan data pegawai dulu.' });
    if (isSeedPin(employeeId, newPin)) {
      return res.status(422).json({ ok: false, error: 'PIN baru tidak boleh sama dengan PIN bawaan.' });
    }
    const accounts = await loadAccounts();
    if (req.user.role !== 'PEMILIK') {
      if (employeeId !== req.user.id) {
        return res.status(403).json({ ok: false, error: 'Anda hanya boleh mengganti PIN sendiri.' });
      }
      const ok = await verifyPin(currentPin || '', accounts.staff[employeeId]?.pinHash || DUMMY_PIN_HASH);
      if (!ok) return res.status(422).json({ ok: false, error: 'PIN lama salah.' });
    }
    // Versi sesi naik: semua token lama pegawai ini (perangkat lain, PIN lama) tidak berlaku lagi.
    const sv = (accounts.staff[employeeId]?.sv ?? 0) + 1;
    accounts.staff[employeeId] = { pinHash: hashPin(newPin), sv };
    await saveAccounts(accounts);
    // Yang mengganti PIN-nya sendiri langsung mendapat token baru supaya tidak ikut keluar.
    res.json({ ok: true, ...(employeeId === req.user.id ? { token: staffTokenFor(target, accounts) } : {}) });
  } catch (err) {
    next(err);
  }
});

v1.post('/auth/logout', requireStaff, async (req, res, next) => {
  try {
    await revokeToken(req.tokenPayload);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

v1.get('/health', (_req, res) => {
  res.json({
    ok: true,
    version: 'v1',
    service: 'dapoer-katendjo-api',
    features: ['joi-validation', 'genai-backend', 'data-science-analytics'],
    authSecretConfigured: Boolean(process.env.AUTH_SECRET),
  });
});

// Versi state (ETag): klien mengirimnya kembali lewat If-Match saat menyimpan, sehingga
// perubahan dari perangkat lain tidak tertimpa diam-diam oleh salinan yang sudah basi.
v1.get('/state', async (req, res, next) => {
  try {
    const state = await ensureDb();
    // Isi jawaban berbeda per pengunjung (publik, pelanggan, staf) tetapi versinya (ETag) sama, jadi
    // browser tidak boleh menyimpan/memakai ulang jawaban ini (tanpa ini staf bisa menerima salinan publik).
    res.set('Cache-Control', 'no-store');
    delete req.headers['if-none-match']; // jangan pernah jawab 304 dari salinan pengunjung lain
    res.set('Vary', 'Authorization, x-customer-token, x-order-refs, x-ds-key');
    res.set('ETag', `"${stateRev(state)}"`);
    res.json(publicState(state, await viewOptions(req, state)));
  } catch (err) {
    next(err);
  }
});

// Semua tulis state (PUT, prediksi DS, riwayat AI, reset) lewat satu antrean supaya baca-ubah-simpan
// tidak saling menimpa.
let stateWriteQueue = Promise.resolve();
function withStateLock(fn) {
  const run = stateWriteQueue.then(fn);
  stateWriteQueue = run.catch(() => {});
  return run;
}

/**
 * PIN pelanggan yang sudah terdaftar hanya boleh diganti Pemilik; staf lain hanya boleh memberi PIN
 * untuk pelanggan baru. PIN yang sama dengan yang tersimpan (sisa state lokal) diabaikan.
 */
async function checkStaffCustomerPins(role, current, pins) {
  if (role === 'PEMILIK' || pins.size === 0) return [];
  const known = new Set((current.customers || []).map((c) => c.id));
  const accounts = await loadAccounts();
  const bad = [];
  for (const [id, pin] of [...pins]) {
    if (!known.has(id)) continue;
    const stored = accounts.customers?.[id]?.pinHash;
    if (stored && (await verifyPin(pin, stored))) pins.delete(id);
    else bad.push(`customers: PIN ${id} hanya boleh diganti Pemilik`);
  }
  return bad;
}

function putStateHandler(req, res, next) {
  if (!req.get('If-Match')) {
    return res.status(428).json({ ok: false, error: 'Muat ulang data terlebih dahulu (versi data wajib dikirim).' });
  }
  const run = withStateLock(async () => {
    const current = await ensureDb();
    const view = await viewOptions(req, current);
    // Browser publik hanya menerima sebagian data; sambung kembali bagian yang disembunyikan,
    // isi ulang kolom tersembunyi, lalu pisahkan PIN pelanggan.
    const submitted = stripEmployeePins(req.body);
    const merged = req.user
      ? keepServerOwned(current, submitted)
      : mergePublicSubmission(current, submitted, { ...view, isStaff: false });
    const restored = restoreHiddenFields(current, merged);
    const { state: nextState, pins } = extractCustomerPins(restored);
    const problems = [...checkStateIntegrity(nextState), ...checkCustomerIntegrity(nextState, pins)];
    if (problems.length > 0) {
      return res
        .status(400)
        .json({ ok: false, error: 'Validasi data gagal', details: problems.slice(0, 10) });
    }
    const currentRev = stateRev(current);
    if (!revMatches(req.get('If-Match'), currentRev)) {
      res.set('ETag', `"${currentRev}"`);
      return res.status(409).json({
        ok: false,
        error: 'Data sudah diubah dari perangkat lain.',
        rev: currentRev,
        state: publicState(current, view),
      });
    }
    // Pengunjung hanya boleh lewat alur pelanggan; staf dibatasi menurut perannya.
    const violations = req.user
      ? [...checkRoleChange(req.user.role, current, nextState, req.user.id), ...(await checkStaffCustomerPins(req.user.role, current, pins))]
      : [
          ...checkAnonymousChange(current, nextState),
          ...checkAnonymousValues(current, nextState, pins, view.viewer?.id ?? null),
        ].slice(0, 10);
    if (violations.length > 0) {
      return res.status(403).json({
        ok: false,
        error: req.user
          ? `Peran ${req.user.role} tidak berhak melakukan perubahan ini.`
          : 'Perubahan ini memerlukan login staf.',
        details: violations,
      });
    }
    const knownIds = new Set((current.customers || []).map((c) => c.id));
    if (!req.user && (nextState.customers || []).some((c) => !knownIds.has(c?.id))) {
      let allowed = false;
      registerLimit(req, res, () => {
        allowed = true;
      });
      if (!allowed) return; // registerLimit sudah menjawab 429
    }
    if (pins.size > 0) {
      const accounts = await loadAccounts();
      accounts.customers ||= {};
      for (const [id, pin] of pins) {
        const old = accounts.customers[id];
        accounts.customers[id] = { pinHash: hashPin(pin), sv: old ? (old.sv ?? 0) + 1 : 0 };
      }
      await saveAccounts(accounts);
    }
    await saveDb(nextState);
    const rev = stateRev(nextState);
    res.set('ETag', `"${rev}"`);
    // Akun yang baru didaftarkan dari halaman pelanggan langsung mendapat token pelanggannya.
    const known = new Set((current.customers || []).map((c) => c.id));
    const registered = req.user ? null : nextState.customers.find((c) => !known.has(c.id) && pins.has(c.id));
    return res.json({ ok: true, rev, ...(registered ? { customerToken: customerTokenFor(registered) } : {}) });
  });
  run.catch(next);
}

// Login pelanggan diperiksa di server; PIN tidak pernah dikirim ke browser.
v1.post('/customers/login', loginRateLimit, validateBody(customerLoginSchema), async (req, res, next) => {
  try {
    const key = `${req.ip}|cust|${req.body.identifier.trim().toLowerCase()}`;
    const locked = loginGuard.lockedFor(key);
    if (locked) {
      res.set('Retry-After', String(locked));
      return res.status(429).json({ ok: false, error: `Terlalu banyak percobaan gagal. Coba lagi dalam ${locked} detik.` });
    }
    const state = await ensureDb();
    const accounts = await loadAccounts();
    let found = null;
    for (const c of findCustomerCandidates(state.customers, req.body.identifier)) {
      const stored = accounts.customers?.[c.id]?.pinHash;
      if (stored && (await verifyPin(req.body.pin, stored))) {
        found = c;
        break;
      }
    }
    if (!found) {
      await verifyPin(req.body.pin, DUMMY_PIN_HASH);
      loginGuard.fail(key);
      return res.status(401).json({ ok: false, error: 'Akun tidak ditemukan atau PIN salah.' });
    }
    loginGuard.succeed(key);
    const { pin: _pin, phoneNormalized: _phone, ...customer } = found;
    res.json({ ok: true, token: customerTokenFor(found, accounts), expiresAt: Date.now() + TOKEN_TTL_MS, customer });
  } catch (err) {
    next(err);
  }
});

// Logout pelanggan: token pelanggan dicabut di server (token yang rusak/kedaluwarsa cukup diabaikan).
v1.post('/customers/logout', async (req, res, next) => {
  try {
    const payload = verifyToken(String(req.get('x-customer-token') || ''), AUTH_SECRET);
    if (payload?.role === CUSTOMER_ROLE) await revokeToken(payload);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Reset PIN pelanggan yang lupa PIN, dilakukan di kasir setelah identitas pelanggan dicek langsung.
// Peran yang boleh: lihat CUSTOMER_PIN_RESET_ROLES (sama dengan yang bisa membuka halaman Pelanggan).
const CUSTOMER_PIN_RESET_ROLES = ['PEMILIK', 'KASIR'];
v1.put('/customers/:id/pin', requireStaff, validateBody(customerPinResetSchema), async (req, res, next) => {
  try {
    if (!CUSTOMER_PIN_RESET_ROLES.includes(req.user.role)) {
      return res.status(403).json({ ok: false, error: 'Peran Anda tidak boleh mereset PIN pelanggan.' });
    }
    const state = await ensureDb();
    const customer = (state.customers || []).find((c) => c.id === req.params.id);
    if (!customer) return res.status(404).json({ ok: false, error: 'Pelanggan tidak ditemukan.' });
    const accounts = await loadAccounts();
    accounts.customers ||= {};
    const sv = (accounts.customers[customer.id]?.sv ?? 0) + 1;
    accounts.customers[customer.id] = { pinHash: hashPin(req.body.newPin), sv };
    await saveAccounts(accounts);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

v1.put('/state', limitAnonymousWrites, validateBody(stateSchema), putStateHandler);

v1.get('/menus', async (req, res, next) => {
  try {
    const state = await ensureDb();
    const menus = req.user ? state.menus : publicState(state).menus;
    res.json({ ok: true, count: menus.length, data: menus });
  } catch (err) {
    next(err);
  }
});

v1.get('/orders', requireStaff, async (_req, res, next) => {
  try {
    const state = await ensureDb();
    res.json({ ok: true, count: state.orders.length, data: state.orders });
  } catch (err) {
    next(err);
  }
});

v1.post('/uploads/menu-image', requireStaff, validateBody(uploadImageSchema), async (req, res, next) => {
  try {
    const { menuId, dataUrl } = req.body;
    const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
    if (!match) {
      return res.status(400).json({ ok: false, error: 'Format gambar tidak valid.' });
    }
    if (IS_VERCEL) {
      return res.json({ ok: true, url: dataUrl });
    }
    const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
    const buffer = Buffer.from(match[2], 'base64');
    const safeId = String(menuId || 'menu').replace(/[^a-zA-Z0-9_-]/g, '');
    const filename = `menu-${safeId}-${Date.now()}.${ext}`;
    await fs.mkdir(UPLOADS_DIR, { recursive: true });
    await fs.writeFile(path.join(UPLOADS_DIR, filename), buffer);
    res.json({ ok: true, url: `/uploads/${filename}` });
  } catch (err) {
    next(err);
  }
});

// Rekomendasi menu dipanggil halaman pelanggan tanpa login: dibatasi per IP agar layanan AI tidak dibanjiri.
const menuRecLimit = createRateLimiter({
  max: Number(process.env.MENU_REC_PER_MIN) || 30,
  message: 'Terlalu banyak permintaan rekomendasi. Coba lagi sebentar.',
});

// Rekomendasi menu "sering dipesan bersama" + upgrade varian (model tim AI Engineering, layanan Python terpisah)
v1.post('/ai/menu-recommendations', menuRecLimit, validateBody(menuRecommendationSchema), async (req, res, next) => {
  try {
    const state = await ensureDb();
    const result = await getMenuRecommendations({
      menuIds: req.body.menuIds,
      limit: req.body.limit,
      menus: state.menus || [],
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    next(err);
  }
});

// Saran akun pembukuan dari deskripsi pengeluaran (model tim AI Engineering, layanan Python terpisah)
v1.post('/ai/expense-classify', requireStaff, validateBody(expenseClassifySchema), async (req, res, next) => {
  try {
    const result = await classifyExpense(req.body.desc);
    res.json({ ok: true, ...result });
  } catch (err) {
    next(err);
  }
});

// Ringkasan keuangan naratif + insight bundling dari angka yang sudah dihitung frontend
v1.post('/ai/finance-narrative', requireStaff, validateBody(financeNarrativeSchema), async (req, res, next) => {
  try {
    const result = await generateFinancialNarrative(req.body);
    res.json({ ok: true, ...result });
  } catch (err) {
    next(err);
  }
});

// Chatbot. Pembeli hanya mendapat data katalog; pemilik wajib login sebagai PEMILIK.
// Tiap pesan bisa memanggil model berbayar, jadi dibatasi per IP (CHAT_RATE_PER_MIN, bawaan 12/menit).
// Pembatas dipasang sebelum cek login, sehingga permintaan tanpa token pun ikut dihitung.
// Batas tulis tanpa login (pesanan & pendaftaran dari halaman pelanggan) per alamat IP. Staf dan
// pipeline DS tidak dibatasi. Catatan: di Vercel hitungan ini per instance server.
const anonWriteLimit = createRateLimiter({
  windowMs: 60_000,
  max: Number(process.env.ANON_WRITE_PER_MIN) || 30,
  message: 'Terlalu banyak permintaan. Coba lagi sebentar.',
});
function limitAnonymousWrites(req, res, next) {
  if (req.user || hasDsKey(req)) return next();
  return anonWriteLimit(req, res, next);
}
// Setiap akun baru mendapat 50 poin dan diskon 20%, jadi pendaftaran dibatasi supaya bonus tidak
// bisa diambil berulang lewat akun palsu. Batas 20 per jam memberi ruang untuk banyak pelanggan yang
// mendaftar dari wifi yang sama (misalnya saat demo di kafe).
const registerLimit = createRateLimiter({
  windowMs: 60 * 60_000,
  max: Number(process.env.REGISTER_PER_HOUR) || 20,
  message: 'Terlalu banyak pendaftaran akun dari jaringan ini. Coba lagi nanti.',
});

const chatLimit = () => createRateLimiter({ max: Number(process.env.CHAT_RATE_PER_MIN) || 12 });

v1.post('/chat/customer', chatLimit(), validateBody(customerChatSchema), async (req, res, next) => {
  try {
    const state = await ensureDb();
    res.json({ ok: true, ...(await askChatbot('customer', req.body, state)) });
  } catch (err) {
    next(err);
  }
});

v1.post('/chat/owner', chatLimit(), requireOwner, validateBody(ownerChatSchema), async (req, res, next) => {
  try {
    const state = await ensureDb();
    res.json({ ok: true, ...(await askChatbot('owner', req.body, state)) });
  } catch (err) {
    next(err);
  }
});

// Integrasi Hasil Tim Data Science
v1.get('/analytics/predictions', requireStaffOrDsKey, async (_req, res, next) => {
  try {
    const state = await ensureDb();
    const predictions = computeDataSciencePredictions(state);
    res.json({ ok: true, data: predictions });
  } catch (err) {
    next(err);
  }
});

// Pipeline Data Science mengirim dengan header x-ds-key (DS_INGEST_KEY); staf yang login juga boleh.
function requireStaffOrDsKey(req, res, next) {
  if (req.user || hasDsKey(req)) return next();
  return res.status(401).json({ ok: false, error: 'Perlu login staf atau kunci Data Science.' });
}

// Hasil prediksi hanya dikirim pipeline Data Science (x-ds-key) atau Pemilik; staf lain cukup membaca.
function requireOwnerOrDsKey(req, res, next) {
  if (hasDsKey(req) || req.user?.role === 'PEMILIK') return next();
  if (req.user) return res.status(403).json({ ok: false, error: 'Hanya Pemilik atau pipeline Data Science yang boleh mengirim prediksi.' });
  return res.status(401).json({ ok: false, error: 'Perlu login Pemilik atau kunci Data Science.' });
}

v1.post('/analytics/predictions', requireOwnerOrDsKey, validateBody(dsPredictionSchema), async (req, res, next) => {
  try {
    const dsInsights = {
      ...req.body,
      generatedAt: req.body.generatedAt || new Date().toISOString(),
    };
    await withStateLock(async () => saveDb({ ...(await ensureDb()), dsInsights }));
    res.json({ ok: true, data: dsInsights });
  } catch (err) {
    next(err);
  }
});

v1.post('/reset', requireOwner, async (_req, res, next) => {
  try {
    await withStateLock(() => saveDb(createInitialState()));
    // Dibaca ulang lewat ensureDb: PIN dari data awal dimigrasi ke hash dan tidak ikut terkirim.
    const fresh = await ensureDb();
    res.set('ETag', `"${stateRev(fresh)}"`);
    res.json(fresh);
  } catch (err) {
    next(err);
  }
});

app.use('/api/v1', v1);

function getLocalIpv4Subnets() {
  const ifaces = os.networkInterfaces();
  const candidates = [];
  const virtualPattern = /(vethernet|wsl|docker|vmware|virtualbox|vbox|hyper-v|tailscale|zerotier|loopback|hamachi)/i;
  for (const [name, list] of Object.entries(ifaces)) {
    for (const info of list || []) {
      if (info.family === 'IPv4' && !info.internal && info.address) {
        const parts = info.address.split('.');
        if (parts.length !== 4) continue;
        const subnet = `${parts[0]}.${parts[1]}.${parts[2]}`;
        const isVirtual = virtualPattern.test(name) || info.address.startsWith('169.254.');
        const isWifi = /(wi-?fi|wlan|wireless)/i.test(name);
        const isPrivate192 = info.address.startsWith('192.168.');
        const score = (isWifi ? 10 : 0) + (isPrivate192 ? 5 : 0) - (isVirtual ? 20 : 0);
        candidates.push({ name, address: info.address, subnet, isVirtual, score });
      }
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  const uniqueSubnets = [];
  const seen = new Set();
  for (const c of candidates) {
    if (!seen.has(c.subnet)) {
      seen.add(c.subnet);
      uniqueSubnets.push(c.subnet);
    }
  }
  return { subnets: uniqueSubnets, interfaces: candidates };
}

function probeTcpPort(host, port = 9100, timeoutMs = 650) {
  return new Promise((resolve) => {
    const started = Date.now();
    const socket = new net.Socket();
    let settled = false;
    const done = (ok) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(ok ? { ip: host, port, latencyMs: Date.now() - started } : null);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
    socket.connect(port, host);
  });
}

app.post('/api/v1/printers/scan-wifi', requireStaff, async (req, res) => {
  try {
    const customPrefix = typeof req.body?.subnet === 'string' ? req.body.subnet.trim() : '';
    const { subnets, interfaces } = getLocalIpv4Subnets();
    const prefixes = customPrefix
      ? [customPrefix.replace(/\.+$/, '')]
      : subnets.filter((_, idx) => idx < 2);
    if (prefixes.length === 0) prefixes.push('192.168.1', '192.168.110');

    const foundMap = new Map();
    const batchSize = 64;
    for (const prefix of prefixes) {
      for (let start = 1; start <= 254; start += batchSize) {
        const batch = [];
        for (let i = start; i < start + batchSize && i <= 254; i += 1) {
          const ip = `${prefix}.${i}`;
          batch.push(probeTcpPort(ip, 9100, 650));
          batch.push(probeTcpPort(ip, 631, 500));
        }
        const results = await Promise.all(batch);
        for (const r of results) {
          if (r && !foundMap.has(`${r.ip}:${r.port}`)) {
            foundMap.set(`${r.ip}:${r.port}`, r);
          }
        }
      }
    }
    res.json({
      ok: true,
      subnet: prefixes.join(', '),
      interfaces: interfaces.map((i) => ({ name: i.name, address: i.address, subnet: i.subnet })),
      printers: Array.from(foundMap.values()),
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err?.message || 'Gagal memindai jaringan Wi-Fi.' });
  }
});

app.get('/api/v1/printers/windows', requireStaff, async (_req, res) => {
  if (IS_VERCEL || process.platform !== 'win32') {
    return res.json({ ok: true, printers: [] });
  }
  try {
    const stdout = await new Promise((resolve, reject) => {
      execFile(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          'Get-Printer | Select-Object Name,DriverName,PortName,Default | ConvertTo-Json -Compress',
        ],
        { timeout: 6000 },
        (err, out) => (err ? reject(err) : resolve(out))
      );
    });
    const parsed = JSON.parse(String(stdout || '[]').trim() || '[]');
    const list = Array.isArray(parsed) ? parsed : [parsed];
    res.json({
      ok: true,
      printers: list.map((p) => ({
        name: p.Name,
        driverName: p.DriverName,
        portName: p.PortName,
        isDefault: Boolean(p.Default),
      })),
    });
  } catch (err) {
    res.json({ ok: false, printers: [], error: err?.message || 'Gagal membaca printer Windows.' });
  }
});

function sendRawToWindowsPrinterServer(printerName, buffer) {
  return new Promise((resolve, reject) => {
    const b64 = buffer.toString('base64');
    const safeName = String(printerName).replace(/'/g, "''");
    const psScript = `
$code = @"
using System;
using System.Runtime.InteropServices;
public class RawPrinterSrv {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Ansi)]
  public class DOCINFOA {
    [MarshalAs(UnmanagedType.LPStr)] public string pDocName;
    [MarshalAs(UnmanagedType.LPStr)] public string pOutputFile;
    [MarshalAs(UnmanagedType.LPStr)] public string pDataType;
  }
  [DllImport("winspool.Drv", EntryPoint = "OpenPrinterA", SetLastError = true, CharSet = CharSet.Ansi)]
  public static extern bool OpenPrinter(string szPrinter, out IntPtr hPrinter, IntPtr pd);
  [DllImport("winspool.Drv", SetLastError = true)]
  public static extern bool ClosePrinter(IntPtr hPrinter);
  [DllImport("winspool.Drv", EntryPoint = "StartDocPrinterA", SetLastError = true, CharSet = CharSet.Ansi)]
  public static extern bool StartDocPrinter(IntPtr hPrinter, int level, [In, MarshalAs(UnmanagedType.LPStruct)] DOCINFOA di);
  [DllImport("winspool.Drv", SetLastError = true)]
  public static extern bool EndDocPrinter(IntPtr hPrinter);
  [DllImport("winspool.Drv", SetLastError = true)]
  public static extern bool StartPagePrinter(IntPtr hPrinter);
  [DllImport("winspool.Drv", SetLastError = true)]
  public static extern bool EndPagePrinter(IntPtr hPrinter);
  [DllImport("winspool.Drv", SetLastError = true)]
  public static extern bool WritePrinter(IntPtr hPrinter, IntPtr pBytes, int dwCount, out int dwWritten);
  public static bool SendBytes(string printerName, byte[] bytes) {
    IntPtr hPrinter;
    if (!OpenPrinter(printerName, out hPrinter, IntPtr.Zero)) return false;
    var di = new DOCINFOA { pDocName = "Dapoer Katendjo POS", pDataType = "RAW" };
    bool ok = false;
    if (StartDocPrinter(hPrinter, 1, di)) {
      if (StartPagePrinter(hPrinter)) {
        IntPtr pUnmanaged = Marshal.AllocCoTaskMem(bytes.Length);
        Marshal.Copy(bytes, 0, pUnmanaged, bytes.Length);
        int written = 0;
        ok = WritePrinter(hPrinter, pUnmanaged, bytes.Length, out written);
        Marshal.FreeCoTaskMem(pUnmanaged);
        EndPagePrinter(hPrinter);
      }
      EndDocPrinter(hPrinter);
    }
    ClosePrinter(hPrinter);
    return ok;
  }
}
"@
Add-Type -TypeDefinition $code -Language CSharp
$bytes = [Convert]::FromBase64String('${b64}')
$ok = [RawPrinterSrv]::SendBytes('${safeName}', $bytes)
if (-not $ok) { exit 1 }
`;
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psScript], { timeout: 8000 }, (err) => {
      if (err) return reject(err);
      resolve();
    });
  });
}

app.post('/api/v1/printers/print-escpos', requireStaff, async (req, res) => {
  const fullAddress = String(req.body?.address || '').trim();
  const text = String(req.body?.text || 'DAPOER KATENDJO\nTest Cetak Printer\n\n\n');
  const openDrawer = Boolean(req.body?.openDrawer);

  if (fullAddress.toUpperCase().startsWith('WIN:')) {
    if (IS_VERCEL || process.platform !== 'win32') {
      return res.status(400).json({ ok: false, error: 'Printer WIN: hanya tersedia di server Windows lokal atau aplikasi Electron.' });
    }
    const printerName = fullAddress.slice(4).trim();
    try {
      const init = Buffer.from([0x1b, 0x40]);
      const body = Buffer.from(text + '\n\n\n', 'utf8');
      const cut = Buffer.from([0x1d, 0x56, 0x42, 0x00]);
      const drawerKick = openDrawer ? Buffer.from([0x1b, 0x70, 0x00, 0x19, 0xfa]) : Buffer.alloc(0);
      await sendRawToWindowsPrinterServer(printerName, Buffer.concat([init, body, cut, drawerKick]));
      return res.json({ ok: true, message: `Terkirim ke printer Windows "${printerName}".` });
    } catch (err) {
      return res.status(502).json({
        ok: false,
        error: err?.message || `Gagal mencetak ke printer Windows "${printerName}".`,
      });
    }
  }

  const rawAddress = fullAddress.replace(/^TCP:/i, '').trim();
  const [host, portStr] = rawAddress.split(':');
  const port = Number(portStr) || 9100;
  if (!host) {
    return res.status(400).json({ ok: false, error: 'Alamat IP printer tidak valid.' });
  }
  try {
    await new Promise((resolve, reject) => {
      const socket = new net.Socket();
      socket.setTimeout(2500);
      socket.once('timeout', () => {
        socket.destroy();
        reject(new Error(`Koneksi ke ${host}:${port} timeout.`));
      });
      socket.once('error', (err) => {
        socket.destroy();
        reject(err);
      });
      socket.connect(port, host, () => {
        // ESC @ (init) + text + GS V 66 0 (partial cut) + optional ESC p (kick cash drawer)
        const init = Buffer.from([0x1b, 0x40]);
        const body = Buffer.from(text + '\n\n\n', 'utf8');
        const cut = Buffer.from([0x1d, 0x56, 0x42, 0x00]);
        const drawerKick = openDrawer ? Buffer.from([0x1b, 0x70, 0x00, 0x19, 0xfa]) : Buffer.alloc(0);
        socket.write(Buffer.concat([init, body, cut, drawerKick]), () => {
          socket.end();
          resolve();
        });
      });
    });
    res.json({ ok: true, message: `Berhasil mencetak ke ${host}:${port}` });
  } catch (err) {
    res.status(502).json({
      ok: false,
      error: `Printer ${host}:${port} tidak merespons (${err?.message || 'offline'}).`,
    });
  }
});

app.post('/api/v1/printers/open-drawer', requireStaff, async (req, res) => {
  const rawAddress = String(req.body?.address || '').replace(/^TCP:/i, '').trim();
  const [host, portStr] = rawAddress.split(':');
  const port = Number(portStr) || 9100;
  if (!host) {
    return res.status(400).json({ ok: false, error: 'Alamat IP printer kasir belum diatur.' });
  }
  try {
    await new Promise((resolve, reject) => {
      const socket = new net.Socket();
      socket.setTimeout(2500);
      socket.once('timeout', () => {
        socket.destroy();
        reject(new Error(`Koneksi ke ${host}:${port} timeout.`));
      });
      socket.once('error', (err) => {
        socket.destroy();
        reject(err);
      });
      socket.connect(port, host, () => {
        // ESC p 0 25 250 -> standar ESC/POS membuka laci kas RJ11 via printer kasir
        const kick = Buffer.from([0x1b, 0x70, 0x00, 0x19, 0xfa]);
        socket.write(kick, () => {
          socket.end();
          resolve();
        });
      });
    });
    res.json({ ok: true, message: `Perintah buka laci kas terkirim ke ${host}:${port}.` });
  } catch (err) {
    res.status(502).json({
      ok: false,
      error: `Gagal membuka laci via ${host}:${port} (${err?.message || 'printer offline'}).`,
    });
  }
});

// Legacy aliases untuk kompatibilitas mundur
app.get('/api/health', (req, res) => res.redirect(307, '/api/v1/health'));
app.get('/api/state', (req, res) => res.redirect(307, '/api/v1/state'));
app.put('/api/state', limitAnonymousWrites, validateBody(stateSchema), putStateHandler);
app.post('/api/upload-image', requireStaff, validateBody(uploadImageSchema), async (req, res, next) => {
  try {
    const { menuId, dataUrl } = req.body;
    const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
    const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
    const buffer = Buffer.from(match[2], 'base64');
    const safeId = String(menuId || 'menu').replace(/[^a-zA-Z0-9_-]/g, '');
    const filename = `menu-${safeId}-${Date.now()}.${ext}`;
    await fs.mkdir(UPLOADS_DIR, { recursive: true });
    await fs.writeFile(path.join(UPLOADS_DIR, filename), buffer);
    res.json({ ok: true, url: `/uploads/${filename}` });
  } catch (err) {
    next(err);
  }
});
app.post('/api/reset', requireOwner, async (_req, res, next) => {
  try {
    await withStateLock(() => saveDb(createInitialState()));
    res.json(await ensureDb());
  } catch (err) {
    next(err);
  }
});

// Global Error Handler (Keandalan pesan error API & Gen AI)
app.use((err, _req, res, _next) => {
  const status = err.statusCode || err.status || 500;
  // Galat yang sengaja dilempar dengan kode status (mis. 503 "layanan AI belum diaktifkan") berisi pesan
  // untuk pengguna. Galat tak terduga (tanpa kode) bisa memuat jalur berkas atau detail internal:
  // catat di log server dan kirim pesan umum saja.
  const deliberate = Boolean(err.statusCode || err.status);
  if (status >= 500) console.error('[server]', err);
  res.status(status).json({
    ok: false,
    error: deliberate && err.message ? err.message : 'Terjadi kesalahan pada server.',
  });
});

if (!isDev && !IS_VERCEL) {
  app.use(express.static(DIST_DIR));
  app.get('*', async (_req, res, next) => {
    try {
      const indexHtml = path.join(DIST_DIR, 'index.html');
      await fs.access(indexHtml);
      res.sendFile(indexHtml);
    } catch {
      next();
    }
  });
}

if (!IS_VERCEL) {
  app.listen(API_PORT, process.env.HOST || '0.0.0.0', () => {
    console.log(`[Dapoer Katendjo API] running at http://localhost:${API_PORT}`);
    if (isDev) {
      const viteBin = process.platform === 'win32' ? 'npx.cmd' : 'npx';
      const child = spawn(viteBin, ['vite'], {
        cwd: ROOT_DIR,
        stdio: 'inherit',
        shell: false,
      });
      child.on('exit', (code) => process.exit(code ?? 0));
    }
  });
}

export default app;
