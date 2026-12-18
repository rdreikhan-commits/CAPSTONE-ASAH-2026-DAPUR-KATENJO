import { createHash } from 'node:crypto';

/** Sidik isi state; berubah bila ada data yang berubah. Dipakai sebagai versi (ETag). */
export function stateRev(state) {
  return createHash('sha1').update(JSON.stringify(state)).digest('hex').slice(0, 16);
}

/** Bandingkan header If-Match (boleh berkutip / W/) dengan versi saat ini. */
export function revMatches(header, rev) {
  if (!header) return true; // klien lama tanpa If-Match tetap dilayani
  return String(header)
    .split(',')
    .map((v) => v.trim().replace(/^W\//, '').replace(/^"|"$/g, ''))
    .some((v) => v === '*' || v === rev);
}

function duplicateIds(items) {
  const seen = new Set();
  const dups = new Set();
  for (const item of items) {
    const id = item && item.id;
    if (id === undefined || id === null) continue;
    if (seen.has(id)) dups.add(id);
    seen.add(id);
  }
  return [...dups];
}

/** Pemeriksaan isi state yang tidak bisa dilakukan skema top-level. Mengembalikan daftar pesan galat. */
export function checkStateIntegrity(state) {
  const errors = [];
  for (const key of ['orders', 'ledger', 'menus', 'customers', 'employees', 'ingredients', 'suppliers']) {
    const dups = duplicateIds(state[key] || []);
    if (dups.length > 0) errors.push(`${key}: ID ganda (${dups.slice(0, 5).join(', ')})`);
  }
  // Username pegawai dipakai untuk login, jadi tidak boleh kembar (huruf besar/kecil dianggap sama).
  const seenUsernames = new Set();
  for (const emp of state.employees || []) {
    const u = String(emp.username || '').trim().toLowerCase();
    if (!u) continue;
    if (seenUsernames.has(u)) errors.push(`employees: username ganda (${u})`);
    seenUsernames.add(u);
  }
  for (const entry of state.ledger || []) {
    if (typeof entry.amount !== 'number' || !Number.isFinite(entry.amount) || entry.amount < 0) {
      errors.push(`ledger ${entry.id}: nominal harus angka tidak negatif`);
      if (errors.length > 20) break;
    }
  }
  for (const order of state.orders || []) {
    if (order.paymentStatus === 'PAID' && (!Array.isArray(order.items) || order.items.length === 0)) {
      errors.push(`order ${order.id}: pesanan lunas tidak punya item`);
    }
    if (typeof order.total === 'number' && order.total < 0) {
      errors.push(`order ${order.id}: total negatif`);
    }
    if (errors.length > 20) break;
  }
  return errors;
}

/** Salinan state tanpa PIN pegawai (PIN hanya hidup sebagai hash di accounts.json). */
export function stripEmployeePins(state) {
  if (!Array.isArray(state.employees) || !state.employees.some((e) => 'pin' in e)) return state;
  return {
    ...state,
    employees: state.employees.map((e) => {
      if (!('pin' in e)) return e;
      const { pin: _pin, ...rest } = e;
      return rest;
    }),
  };
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Kunci yang boleh berubah lewat alur pelanggan tanpa login (self-order & daftar akun).
const ANON_FREE_KEYS = new Set(['aiHistory', 'dsInsights', 'etalase', 'stockLogs', 'activityLogs']);
const ANON_CUSTOMER_FIELDS = ['visits', 'totalSpent', 'loyaltyPoints', 'lastVisit', 'welcomeDiscountUsed', 'isNewMember'];

function byId(items, idKey = 'id') {
  return new Map((items || []).map((x) => [x[idKey], x]));
}

function onlyFieldsDiffer(a, b, allowed) {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) if (!allowed.includes(k) && !same(a[k], b[k])) return k;
  return null;
}


// Koleksi yang bagi peran terbatas hanya boleh berubah di penghitungnya (mis. soldCount naik karena penjualan).
const COUNTER_FIELDS = {
  menus: ['soldCount'],
  ingredients: ['usedGram'],
  promos: ['usageCount', 'totalDiscountGiven'],
};

/**
 * Jatah penurunan penghitung akibat open bill yang dibatalkan atau dikurangi: porsi terjual per menu
 * dan gram bahan per resep. Hanya pesanan yang belum lunas yang memberi jatah.
 */
function returnedByOpenBills(current, next) {
  const soldCount = new Map();
  const usedGram = new Map();
  const add = (map, key, n) => map.set(key, (map.get(key) || 0) + n);
  const qtyByMenu = (order) => {
    const out = new Map();
    for (const it of order?.items || []) add(out, it.menuId, it.qty);
    return out;
  };
  const nextOrders = byId(next.orders);
  const menus = byId(current.menus);
  const inEtalase = new Set((current.etalase || []).map((e) => e.menuId));
  for (const order of current.orders || []) {
    if (order.paymentStatus !== 'UNPAID') continue;
    const after = nextOrders.get(order.id);
    if (after && after.paymentStatus !== 'UNPAID') continue;
    const kept = qtyByMenu(after);
    for (const [menuId, qty] of qtyByMenu(order)) {
      const removed = qty - (kept.get(menuId) || 0);
      if (removed <= 0) continue;
      add(soldCount, menuId, removed);
      const menu = menus.get(menuId);
      // Menu etalase sudah memotong bahan saat dimasak, jadi pembatalan tidak mengembalikan bahan.
      if (!menu || (menu.stockMode === 'ETALASE_BATCH' && inEtalase.has(menuId))) continue;
      for (const r of menu.recipe || []) add(usedGram, r.ingId, r.gram * removed);
    }
  }
  return { soldCount, usedGram };
}

function checkCounterOnly(k, fields, current, next, bad, allowedDrop = {}) {
  const idKey = k === 'promos' ? 'code' : 'id';
  const cur = byId(current[k], idKey);
  const nxt = next[k] || [];
  if (nxt.length !== (current[k] || []).length) bad.push(`${k}: jumlah data tidak boleh berubah`);
  for (const n of nxt) {
    const old = cur.get(n[idKey]);
    if (!old) {
      bad.push(`${k}: data baru tidak boleh ditambah`);
      continue;
    }
    const field = onlyFieldsDiffer(old, n, fields);
    if (field) bad.push(`${k}: ${n.id || n.code}.${field} tidak boleh diubah`);
    for (const f of fields) {
      // Toleransi 0,01 untuk pembulatan gram di sisi browser.
      if (typeof old[f] === 'number' && old[f] - n[f] > (allowedDrop[f]?.get(n[idKey]) || 0) + 0.01) {
        bad.push(`${k}: ${f} tidak boleh turun`);
      }
    }
  }
}

/**
 * Perubahan state yang BOLEH datang tanpa login staf: hanya yang dilakukan alur pelanggan
 * (pesanan baru, pendaftaran akun, pemakaian stok/poin/promo). Semua selebihnya (harga, pegawai,
 * pengaturan, laporan, hapus data) harus lewat login staf. Mengembalikan daftar pelanggaran.
 */
export function checkAnonymousChange(current, next) {
  const bad = [];
  const keys = new Set([...Object.keys(current), ...Object.keys(next)]);
  const guarded = ['orders', 'ledger', 'customers', 'ingredients', 'menus', 'promos', 'stockLogs', 'activityLogs'];

  for (const k of keys) {
    if (ANON_FREE_KEYS.has(k) || guarded.includes(k)) continue;
    if (!same(current[k], next[k])) bad.push(`"${k}" tidak boleh diubah tanpa login staf`);
  }

  // Koleksi append-only: data lama tidak boleh hilang.
  for (const k of ['orders', 'ledger', 'customers', 'stockLogs', 'activityLogs']) {
    const nextMap = byId(next[k]);
    for (const old of current[k] || []) {
      if (!nextMap.has(old.id)) bad.push(`${k}: data ${old.id} tidak boleh dihapus tanpa login staf`);
    }
  }

  // Pesanan & jurnal lama tidak boleh diubah; yang baru dibatasi jenisnya.
  const curOrders = byId(current.orders);
  for (const o of next.orders || []) {
    const old = curOrders.get(o.id);
    if (old) {
      if (!same(old, o)) bad.push(`orders: ${o.id} tidak boleh diubah tanpa login staf`);
    } else if (o.channel !== 'Mobile Self-Order') {
      bad.push(`orders: ${o.id} bukan pesanan self-order`);
    }
  }
  const curLedger = byId(current.ledger);
  for (const l of next.ledger || []) {
    const old = curLedger.get(l.id);
    if (old) {
      if (!same(old, l)) bad.push(`ledger: ${l.id} tidak boleh diubah tanpa login staf`);
    } else if (l.type !== 'INCOME') {
      bad.push(`ledger: ${l.id} bukan pemasukan`);
    }
  }

  // Pelanggan: akun lama hanya boleh berubah di poin/kunjungan, tidak di identitas atau PIN.
  const curCust = byId(current.customers);
  for (const c of next.customers || []) {
    const old = curCust.get(c.id);
    if (!old) continue;
    const field = onlyFieldsDiffer(old, c, ANON_CUSTOMER_FIELDS);
    if (field) bad.push(`customers: ${c.id}.${field} tidak boleh diubah tanpa login staf`);
  }

  // Menu, bahan, promo: hanya penghitung yang boleh naik.
  for (const [k, fields] of Object.entries(COUNTER_FIELDS)) checkCounterOnly(k, fields, current, next, bad);
  return bad.slice(0, 10);
}

// Siapa selain Pemilik yang boleh mengubah isi penuh suatu bagian state. Mengikuti akses modul di UI
// (App.tsx ADMIN_MODULES): bagian lain yang tidak tercantum bebas bagi semua staf yang login,
// kecuali pelanggan dan jurnal yang punya aturan sendiri di checkRoleChange.
const FULL_ACCESS = {
  employees: [],
  fixedAssets: [],
  salesReturn: [],
  otherTaxExpense: [],
  baseInitialCash: [],
  baseOwnerCapitalOffset: [],
  settings: ['KASIR', 'DAPUR'],
  tables: ['KASIR', 'DAPUR'],
  suppliers: ['KASIR', 'DAPUR'],
  purchases: ['DAPUR'],
  menus: ['DAPUR'],
  ingredients: ['DAPUR'],
  promos: [],
};

/**
 * Batas perubahan state bagi staf yang login selain Pemilik. Pemilik tidak dibatasi.
 * Mengembalikan daftar pelanggaran (kosong = boleh).
 */
export function checkRoleChange(role, current, next) {
  if (role === 'PEMILIK') return [];
  const bad = [];
  // Hanya Kasir (selain Pemilik) yang mengelola open bill, jadi hanya Kasir yang mendapat jatah ini.
  const allowedDrop = role === 'KASIR' ? returnedByOpenBills(current, next) : {};
  for (const [k, roles] of Object.entries(FULL_ACCESS)) {
    if (roles.includes(role) || same(current[k], next[k])) continue;
    if (COUNTER_FIELDS[k]) checkCounterOnly(k, COUNTER_FIELDS[k], current, next, bad, allowedDrop);
    else bad.push(`"${k}" hanya boleh diubah oleh Pemilik${roles.length ? ' atau ' + roles.join('/') : ''}`);
  }
  // Data pelanggan dikelola Pemilik dan Kasir (modul Pelanggan). Dapur/Waiters hanya boleh menambah
  // pelanggan baru dan memperbarui poin/kunjungan lewat pesanan, bukan identitas atau menghapus akun.
  if (role !== 'KASIR') {
    const nextCust = byId(next.customers);
    for (const old of current.customers || []) {
      const now = nextCust.get(old.id);
      if (!now) bad.push(`customers: ${old.id} hanya boleh dihapus Pemilik atau Kasir`);
      else {
        const field = onlyFieldsDiffer(old, now, ANON_CUSTOMER_FIELDS);
        if (field) bad.push(`customers: ${old.id}.${field} hanya boleh diubah Pemilik atau Kasir`);
      }
    }
  }
  // Jurnal keuangan lama hanya boleh diubah/dihapus Pemilik; staf lain hanya menambah catatan baru.
  const nextLedger = byId(next.ledger);
  for (const old of current.ledger || []) {
    const now = nextLedger.get(old.id);
    if (!now) bad.push(`ledger: ${old.id} hanya boleh dihapus Pemilik`);
    else if (!same(old, now)) bad.push(`ledger: ${old.id} hanya boleh diubah Pemilik`);
  }
  return bad.slice(0, 10);
}
