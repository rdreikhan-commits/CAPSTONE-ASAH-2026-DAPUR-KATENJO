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

// Bagian state yang hanya ditulis server sendiri: riwayat AI (/ai/*) dan hasil prediksi DS
// (POST /analytics/predictions). Kiriman PUT /state dari staf tidak bisa mengubah atau menghapusnya.
const SERVER_OWNED_KEYS = ['aiHistory', 'dsInsights'];

/** Salinan state kiriman dengan bagian milik server diambil dari data tersimpan. */
export function keepServerOwned(current, next) {
  const out = { ...next };
  for (const key of SERVER_OWNED_KEYS) {
    if (key in current) out[key] = current[key];
    else delete out[key];
  }
  return out;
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
// (App.tsx ADMIN_MODULES). Pesanan, pelanggan, jurnal, absensi, dan catatan log punya aturan sendiri
// di checkRoleChange; hasil AI/DS (aiHistory, dsInsights) diisi server lewat keepServerOwned.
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

// Bagian pesanan yang boleh diubah Kasir selama pesanan belum lunas: tambah/kurangi item (Edit Bill)
// dan pelunasan. Pesanan yang sudah lunas hanya boleh berubah statusnya (Baru/Diproses/Selesai).
const OPEN_BILL_FIELDS = ['items', 'subtotal', 'total', 'notes', 'discount', 'promoCode', 'payment', 'paymentStatus', 'status'];
const ORDER_STATUSES = ['Baru', 'Diproses', 'Selesai'];
const WELCOME_BONUS_POINTS = 50;
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const norm = (s) => String(s || '').trim().toLowerCase();

function promoDiscount(promos, code, subtotal) {
  const promo = (promos || []).find((p) => p.code === code);
  if (!promo || !promo.active || subtotal < (promo.minSpend || 0)) return 0;
  const raw = promo.type === 'PERCENT' ? Math.round((subtotal * promo.value) / 100) : promo.value;
  return Math.min(subtotal, Math.max(0, Number(raw) || 0));
}

/** Pesanan lama: hapus/ubah dibatasi menurut peran (lihat OPEN_BILL_FIELDS). */
function checkOrderChanges(role, current, next, bad) {
  const nextOrders = byId(next.orders);
  const menus = byId(current.menus);
  for (const old of current.orders || []) {
    const now = nextOrders.get(old.id);
    const openBill = old.paymentStatus === 'UNPAID';
    if (!now) {
      if (!(role === 'KASIR' && openBill)) bad.push(`orders: ${old.id} hanya boleh dihapus Pemilik`);
      continue;
    }
    if (old.status !== now.status && !ORDER_STATUSES.includes(now.status)) bad.push(`orders: ${old.id} status tidak dikenal`);
    if (!onlyFieldsDiffer(old, now, ['status'])) continue;
    if (role !== 'KASIR' || !openBill) {
      bad.push(
        openBill
          ? `orders: ${old.id} hanya statusnya yang boleh diubah peran ${role}`
          : `orders: ${old.id} sudah lunas, hanya Pemilik yang boleh mengubahnya`
      );
      continue;
    }
    const field = onlyFieldsDiffer(old, now, OPEN_BILL_FIELDS);
    if (field) {
      bad.push(`orders: ${old.id}.${field} tidak boleh diubah`);
      continue;
    }
    if (!['UNPAID', 'PAID'].includes(now.paymentStatus)) bad.push(`orders: ${old.id} status bayar tidak dikenal`);
    // Harga item lama tetap; item baru memakai harga menu.
    const oldPrice = new Map((old.items || []).map((it) => [it.menuId, it.price]));
    for (const it of now.items || []) {
      const expected = oldPrice.has(it.menuId) ? oldPrice.get(it.menuId) : menus.get(it.menuId)?.price;
      if (expected !== undefined && !same(expected, it.price)) bad.push(`orders: ${old.id} harga ${it.menuId} tidak sesuai`);
    }
    const sub = num(now.subtotal);
    const total = num(now.total);
    const disc = num(now.discount) ?? 0;
    const items = now.items || [];
    if (sub !== null && items.every((it) => num(it.price) !== null && num(it.qty) !== null)) {
      const sum = items.reduce((s, it) => s + it.price * it.qty, 0);
      if (Math.abs(sum - sub) > 1) bad.push(`orders: ${old.id} subtotal tidak sesuai item`);
    }
    if (disc < 0 || (sub !== null && disc > sub)) bad.push(`orders: ${old.id} diskon tidak sah`);
    // Diskon open bill hanya dari voucher promo saat pelunasan.
    if (sub !== null && disc !== (num(old.discount) ?? 0) && disc > promoDiscount(current.promos, now.promoCode, sub) + 1) {
      bad.push(`orders: ${old.id} diskon melebihi voucher`);
    }
    if (sub !== null && total !== null && Math.abs(total - Math.max(0, sub - disc)) > 1) {
      bad.push(`orders: ${old.id} total tidak sesuai subtotal dan diskon`);
    }
  }
}

// Pesanan baru dari staf hanya lewat Kasir POS (Pemilik tidak dibatasi). Item custom POS (id custom_…)
// boleh berharga bebas karena dipakai untuk menu di luar katalog.
const NEW_ORDER_ROLES = ['KASIR'];
const MAX_QTY_PER_ITEM = 200;
const WELCOME_DISCOUNT_RATE = 0.2;
const isCustomItem = (it, menus) => String(it?.menuId || '').startsWith('custom_') && !menus.has(it.menuId);

/** Pelanggan yang dituju pesanan: lewat customerId, atau nama untuk pesanan kasir. */
function customerOf(order, customers) {
  if (order.customerId) return customers.find((c) => c.id === order.customerId) || null;
  const name = norm(order.customer);
  return name ? customers.find((c) => norm(c.name) === name) || null : null;
}

/**
 * Pesanan baru dari staf: hanya Kasir yang boleh menambah, dan nilainya harus sah (harga menu,
 * subtotal, total, serta diskon yang tertutup voucher, diskon member, atau poin yang benar-benar dipakai).
 */
function checkNewOrders(role, current, next, bad) {
  const known = new Set((current.orders || []).map((o) => o.id));
  const added = (next.orders || []).filter((o) => !known.has(o?.id));
  if (added.length === 0) return;
  if (!NEW_ORDER_ROLES.includes(role)) {
    bad.push(`orders: pesanan baru hanya boleh dibuat Kasir atau Pemilik`);
    return;
  }
  const menus = byId(current.menus);
  const curCust = current.customers || [];
  const nextCust = next.customers || [];
  // Sisa poin yang benar-benar dipakai per pelanggan = saldo lama + poin didapat − saldo baru.
  const paid = newlyPaid(current, next);
  const pointsBudget = new Map();
  const welcomeUsed = new Set();
  for (const c of curCust) {
    const now = nextCust.find((x) => x.id === c.id);
    if (!now) continue;
    const earned = allowanceFor(now, paid).earned;
    pointsBudget.set(c.id, Math.max(0, (Number(c.loyaltyPoints) || 0) + earned - (Number(now.loyaltyPoints) || 0)));
    if (!c.welcomeDiscountUsed && now.welcomeDiscountUsed) welcomeUsed.add(c.id);
  }

  for (const o of added) {
    const items = Array.isArray(o.items) ? o.items : [];
    if (items.length === 0) bad.push(`orders: ${o.id} tanpa item`);
    let subtotal = 0;
    for (const it of items) {
      const qtyOk = Number.isInteger(it?.qty) && it.qty >= 1 && it.qty <= MAX_QTY_PER_ITEM;
      if (!qtyOk) bad.push(`orders: ${o.id} jumlah item tidak wajar`);
      const menu = menus.get(it?.menuId);
      if (menu) {
        if (it.price !== menu.price) bad.push(`orders: ${o.id} harga ${menu.name} tidak sesuai menu`);
      } else if (!isCustomItem(it, menus) || o.channel !== 'POS Walk-in') {
        bad.push(`orders: ${o.id} memuat menu yang tidak ada`);
      } else if (num(it.price) === null || it.price < 0) {
        bad.push(`orders: ${o.id} harga item custom tidak sah`);
      }
      subtotal += (Number(it?.price) || 0) * (Number(it?.qty) || 0);
    }
    const sub = num(o.subtotal);
    if (sub === null || Math.abs(sub - subtotal) > 1) bad.push(`orders: ${o.id} subtotal tidak sesuai item`);
    if (!ORDER_STATUSES.includes(o.status)) bad.push(`orders: ${o.id} status tidak dikenal`);
    if (!['PAID', 'UNPAID'].includes(o.paymentStatus)) bad.push(`orders: ${o.id} status bayar tidak sah`);
    const discount = num(o.discount) ?? 0;
    if (discount < 0 || discount > subtotal) bad.push(`orders: ${o.id} diskon tidak sah`);
    const total = num(o.total);
    if (total === null || Math.abs(total - (subtotal - discount)) > 1) {
      bad.push(`orders: ${o.id} total tidak sesuai subtotal dan diskon`);
    }
    if (o.paymentStatus === 'UNPAID') {
      if (discount !== 0) bad.push(`orders: ${o.id} open bill belum boleh diberi diskon`);
      continue;
    }
    if (discount <= 1) continue;
    // Dasar diskon: voucher promo, atau diskon member baru 20% (sekali, tidak bisa digabung voucher).
    const cust = customerOf(o, curCust);
    let base = promoDiscount(current.promos, o.promoCode, subtotal);
    if (!base && cust && welcomeUsed.has(cust.id)) {
      base = Math.round(subtotal * WELCOME_DISCOUNT_RATE);
      welcomeUsed.delete(cust.id);
    }
    const rest = Math.max(0, discount - base - 1);
    if (rest === 0) continue;
    const need = Math.ceil(rest / 100);
    const left = cust ? pointsBudget.get(cust.id) || 0 : 0;
    if (need > left) {
      bad.push(`orders: ${o.id} diskon melebihi voucher dan poin pelanggan`);
      continue;
    }
    pointsBudget.set(cust.id, left - need);
  }
}

/** Pesanan yang lunas di kiriman ini (baru lunas, atau open bill yang dilunasi). */
function newlyPaid(current, next) {
  const cur = byId(current.orders);
  return (next.orders || []).filter((o) => o.paymentStatus === 'PAID' && cur.get(o.id)?.paymentStatus !== 'PAID');
}

/** Jatah perubahan poin/kunjungan seorang pelanggan dari pesanan yang lunas di kiriman ini. */
function allowanceFor(customer, paid) {
  const mine = paid.filter((o) =>
    o.customerId ? o.customerId === customer.id : norm(o.customer) !== '' && norm(o.customer) === norm(customer.name)
  );
  return {
    count: mine.length,
    spent: mine.reduce((s, o) => s + Math.max(0, Number(o.total) || 0), 0),
    earned: mine.reduce((s, o) => s + Math.floor(Math.max(0, Number(o.total) || 0) / 1000), 0),
    redeemable: mine.reduce((s, o) => s + Math.ceil(Math.max(0, Number(o.discount) || 0) / 100), 0),
  };
}

/**
 * Poin, kunjungan, total belanja, dan status diskon member hanya boleh berubah sebesar pesanan
 * yang lunas di kiriman yang sama, bukan diisi angka bebas.
 */
function checkLoyaltyChanges(current, next, bad) {
  const paid = newlyPaid(current, next);
  const cur = byId(current.customers);
  for (const c of next.customers || []) {
    const old = cur.get(c.id);
    const a = allowanceFor(c, paid);
    const visits = Number(c.visits) || 0;
    const spent = Number(c.totalSpent) || 0;
    const pts = Number(c.loyaltyPoints) || 0;
    if (pts < 0) bad.push(`customers: ${c.id} poin negatif`);
    if (!old) {
      // Pelanggan baru dari kasir/self-order: bonus pendaftaran + poin dari pesanannya.
      if (pts > WELCOME_BONUS_POINTS + a.earned || visits > a.count || spent > a.spent + 1) {
        bad.push(`customers: ${c.id} poin/kunjungan awal tidak sesuai pesanan`);
      }
      continue;
    }
    const oldVisits = Number(old.visits) || 0;
    const oldSpent = Number(old.totalSpent) || 0;
    const oldPts = Number(old.loyaltyPoints) || 0;
    if (visits < oldVisits || visits > oldVisits + a.count) bad.push(`customers: ${c.id}.visits tidak sesuai pesanan`);
    if (spent < oldSpent - 1 || spent > oldSpent + a.spent + 1) bad.push(`customers: ${c.id}.totalSpent tidak sesuai pesanan`);
    if (pts > oldPts + a.earned || pts < oldPts - a.redeemable) bad.push(`customers: ${c.id}.loyaltyPoints tidak sesuai pesanan`);
    if (old.welcomeDiscountUsed && !c.welcomeDiscountUsed) bad.push(`customers: ${c.id} diskon member tidak bisa diaktifkan lagi`);
    if (!old.welcomeDiscountUsed && c.welcomeDiscountUsed && a.count === 0) {
      bad.push(`customers: ${c.id} diskon member hanya terpakai lewat pesanan`);
    }
    if (!old.isNewMember && c.isNewMember) bad.push(`customers: ${c.id} status member baru tidak bisa dikembalikan`);
  }
}

// Catatan yang hanya boleh ditambah staf selain Pemilik (yang lama tidak boleh diubah/dihapus).
const APPEND_ONLY_FOR_STAFF = ['activityLogs', 'stockLogs', 'shiftReconciliations'];

function checkAppendOnly(current, next, bad) {
  for (const k of APPEND_ONLY_FOR_STAFF) {
    const nxt = byId(next[k]);
    for (const old of current[k] || []) {
      if (old?.id === undefined) continue;
      const now = nxt.get(old.id);
      if (!now) bad.push(`${k}: ${old.id} hanya boleh dihapus Pemilik`);
      else if (!same(old, now)) bad.push(`${k}: ${old.id} catatan lama tidak boleh diubah`);
    }
  }
}

/** Absensi: selain Pemilik hanya boleh mencatat dan mengubah absensinya sendiri. */
function checkOwnAttendance(userId, current, next, bad) {
  if (!userId) return;
  const cur = byId(current.attendances);
  const nxt = byId(next.attendances);
  for (const old of current.attendances || []) {
    const now = nxt.get(old.id);
    if (!now) bad.push(`attendances: ${old.id} hanya boleh dihapus Pemilik`);
    else if (!same(old, now) && (old.employeeId !== userId || now.employeeId !== userId)) {
      bad.push(`attendances: ${old.id} absensi pegawai lain hanya boleh diubah Pemilik`);
    }
  }
  for (const a of next.attendances || []) {
    if (!cur.has(a.id) && a.employeeId !== userId) bad.push(`attendances: ${a.id} absensi pegawai lain hanya boleh dicatat Pemilik`);
  }
}

/**
 * Batas perubahan state bagi staf yang login selain Pemilik. Pemilik tidak dibatasi.
 * `userId` adalah ID pegawai yang login (untuk absensi). Mengembalikan daftar pelanggaran (kosong = boleh).
 */
export function checkRoleChange(role, current, next, userId = null) {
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
  checkOrderChanges(role, current, next, bad);
  checkNewOrders(role, current, next, bad);
  checkLoyaltyChanges(current, next, bad);
  checkAppendOnly(current, next, bad);
  checkOwnAttendance(userId, current, next, bad);
  return bad.slice(0, 10);
}
