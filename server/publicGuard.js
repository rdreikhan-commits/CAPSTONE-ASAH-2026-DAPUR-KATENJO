// Penjaga jalur publik (pengunjung tanpa login staf): data yang disembunyikan dari browser,
// PIN pelanggan, dan pemeriksaan NILAI perubahan dari alur self-order. Aturan bentuk perubahan
// (data apa yang boleh berubah) tetap di stateRules.js; modul ini menambah batas angkanya.

/** Kolom yang hanya dikirim ke staf yang login. PIN pelanggan tidak pernah dikirim ke siapa pun. */
const HIDDEN_FROM_PUBLIC = {
  customers: ['phoneNormalized'],
  employees: ['monthlySalary', 'phone'],
};
const RESTORABLE = {
  customers: ['phoneNormalized'],
  employees: ['monthlySalary', 'phone'],
};

const CUSTOMER_PIN = /^\d{4}$/;
const MAX_QTY_PER_ITEM = 100;
const MAX_NEW_LOGS = 5;
const WELCOME_BONUS_POINTS = 50;
const WELCOME_DISCOUNT_RATE = 0.2;

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const byKey = (items, key = 'id') => new Map((items || []).map((x) => [x?.[key], x]));
const norm = (s) => String(s || '').trim().toLowerCase();

function omit(obj, fields) {
  const out = { ...obj };
  for (const f of fields) delete out[f];
  return out;
}

/** State yang aman dikirim ke browser. Staf tetap melihat gaji & nomor HP; publik tidak. */
export function publicState(state, isStaff) {
  const customers = (state.customers || []).map((c) =>
    omit(c, isStaff ? ['pin'] : ['pin', ...HIDDEN_FROM_PUBLIC.customers])
  );
  if (isStaff) return { ...state, customers };
  return {
    ...state,
    customers,
    employees: (state.employees || []).map((e) => omit(e, HIDDEN_FROM_PUBLIC.employees)),
  };
}

/**
 * Browser tidak pernah menerima kolom tersembunyi, jadi saat ia mengirim state kembali kolom itu
 * kosong. Isi ulang dari data server untuk data yang sudah ada, supaya tidak terhapus.
 */
export function restoreHiddenFields(current, next) {
  const out = { ...next };
  for (const [key, fields] of Object.entries(RESTORABLE)) {
    if (!Array.isArray(next[key])) continue;
    const cur = byKey(current[key]);
    out[key] = next[key].map((item) => {
      const old = cur.get(item?.id);
      if (!old) return item;
      // Pertahankan urutan kolom data lama: perbandingan & versi state memakai JSON.stringify.
      const filled = {};
      for (const k of Object.keys(old)) {
        if (k in item) filled[k] = item[k];
        else if (fields.includes(k)) filled[k] = old[k];
      }
      for (const k of Object.keys(item)) if (!(k in filled)) filled[k] = item[k];
      return filled;
    });
  }
  return out;
}

/** Pisahkan PIN pelanggan dari state: PIN disimpan sebagai hash di accounts.json, bukan di state. */
export function extractCustomerPins(state) {
  const pins = new Map();
  if (!Array.isArray(state.customers) || !state.customers.some((c) => c && 'pin' in c)) {
    return { state, pins };
  }
  const customers = state.customers.map((c) => {
    if (!c || !('pin' in c)) return c;
    const { pin, ...rest } = c;
    if (pin !== undefined && pin !== null && String(pin).trim() !== '') pins.set(c.id, String(pin).trim());
    return rest;
  });
  return { state: { ...state, customers }, pins };
}

/** Nomor HP pelanggan unik dan PIN pelanggan baru berformat 4 angka. */
export function checkCustomerIntegrity(state, pins = new Map()) {
  const errors = [];
  const seen = new Set();
  for (const c of state.customers || []) {
    const phone = String(c?.phoneNormalized || '').trim();
    if (!phone) continue;
    if (seen.has(phone)) errors.push('customers: nomor HP sudah terdaftar');
    seen.add(phone);
  }
  for (const [id, pin] of pins) {
    if (!CUSTOMER_PIN.test(pin)) errors.push(`customers: PIN ${id} harus 4 angka`);
  }
  return [...new Set(errors)];
}

function promoDiscountFor(order, subtotal, promos) {
  const code = order.promoCode;
  if (!code || code === 'NONE') return 0;
  const promo = (promos || []).find((p) => p.code === code && p.active && subtotal >= (p.minSpend || 0));
  if (!promo) return -1; // kode tidak sah
  const raw = promo.type === 'PERCENT' ? Math.round((subtotal * promo.value) / 100) : promo.value;
  return Math.min(subtotal, raw);
}

/** Periksa satu pesanan self-order baru: harga dari menu, total, dan batas diskon. */
function checkNewOrder(order, current, bad) {
  const menus = byKey(current.menus);
  const items = Array.isArray(order.items) ? order.items : [];
  if (items.length === 0) bad.push(`orders: ${order.id} tanpa item`);
  let subtotal = 0;
  for (const it of items) {
    const menu = menus.get(it?.menuId);
    if (!menu) {
      bad.push(`orders: ${order.id} memuat menu yang tidak ada`);
      continue;
    }
    if (!Number.isInteger(it.qty) || it.qty < 1 || it.qty > MAX_QTY_PER_ITEM) {
      bad.push(`orders: ${order.id} jumlah item tidak wajar`);
    }
    if (it.price !== menu.price) bad.push(`orders: ${order.id} harga ${menu.name} tidak sesuai menu`);
    subtotal += menu.price * (Number(it.qty) || 0);
  }
  if (order.subtotal !== subtotal) bad.push(`orders: ${order.id} subtotal tidak sesuai harga menu`);
  if (order.status !== 'Baru') bad.push(`orders: ${order.id} status awal harus Baru`);
  if (!['PAID', 'UNPAID'].includes(order.paymentStatus)) bad.push(`orders: ${order.id} status bayar tidak sah`);

  const discount = Number(order.discount) || 0;
  if (discount < 0 || order.total !== subtotal - discount) {
    bad.push(`orders: ${order.id} total tidak sesuai subtotal dan diskon`);
  }
  const customer = (current.customers || []).find((c) => norm(c.name) === norm(order.customer));
  const welcome =
    customer && !customer.welcomeDiscountUsed ? Math.round(subtotal * WELCOME_DISCOUNT_RATE) : 0;
  const promo = promoDiscountFor(order, subtotal, current.promos);
  if (promo < 0) bad.push(`orders: ${order.id} kode promo tidak berlaku`);
  const points = customer ? (Number(customer.loyaltyPoints) || 0) * 100 : 0;
  const maxDiscount = Math.min(subtotal, welcome + Math.max(0, promo) + points);
  if (discount > maxDiscount + 1) bad.push(`orders: ${order.id} diskon melebihi hak pelanggan`);
  return { subtotal, discount, total: order.total };
}

/** Pemakaian stok dan penghitung yang wajar dari sekumpulan pesanan baru. */
function expectedUsage(newOrders, current) {
  const sold = new Map();
  const grams = new Map();
  const etalaseQty = new Map();
  const promoUse = new Map();
  const add = (m, k, n) => m.set(k, (m.get(k) || 0) + n);
  const menus = byKey(current.menus);
  const etalase = byKey(current.etalase, 'menuId');
  for (const o of newOrders) {
    for (const it of o.items || []) {
      const menu = menus.get(it.menuId);
      if (!menu) continue;
      const qty = Number(it.qty) || 0;
      add(sold, menu.id, qty);
      if (menu.stockMode === 'ETALASE_BATCH' && etalase.has(menu.id)) add(etalaseQty, menu.id, qty);
      else for (const r of menu.recipe || []) add(grams, r.ingId, r.gram * qty);
    }
    if (o.promoCode && o.promoCode !== 'NONE') {
      const u = promoUse.get(o.promoCode) || { count: 0, discount: 0 };
      promoUse.set(o.promoCode, { count: u.count + 1, discount: u.discount + (Number(o.discount) || 0) });
    }
  }
  return { sold, grams, etalaseQty, promoUse };
}

const EPS = 0.01;

function checkCounters(current, next, usage, bad) {
  const delta = (o, n, f) => (Number(n?.[f]) || 0) - (Number(o?.[f]) || 0);
  const curMenus = byKey(current.menus);
  for (const m of next.menus || []) {
    const d = delta(curMenus.get(m.id), m, 'soldCount');
    if (d > (usage.sold.get(m.id) || 0) + EPS) bad.push(`menus: soldCount ${m.id} naik melebihi pesanan`);
  }
  const curIng = byKey(current.ingredients);
  for (const i of next.ingredients || []) {
    const d = delta(curIng.get(i.id), i, 'usedGram');
    if (d > (usage.grams.get(i.id) || 0) + EPS) bad.push(`ingredients: usedGram ${i.id} naik melebihi resep pesanan`);
  }
  const curPromos = byKey(current.promos, 'code');
  for (const p of next.promos || []) {
    const u = usage.promoUse.get(p.code) || { count: 0, discount: 0 };
    const old = curPromos.get(p.code);
    if (delta(old, p, 'usageCount') > u.count) bad.push(`promos: usageCount ${p.code} tidak wajar`);
    if (delta(old, p, 'totalDiscountGiven') > u.discount + 1) bad.push(`promos: totalDiscountGiven ${p.code} tidak wajar`);
  }

  // Etalase: hanya soldQty & totalSoldCost yang boleh naik, sebatas porsi yang dipesan.
  const curEt = byKey(current.etalase, 'menuId');
  const nextEt = next.etalase || [];
  if (nextEt.length !== (current.etalase || []).length) bad.push('etalase: jumlah data tidak boleh berubah');
  for (const e of nextEt) {
    const old = curEt.get(e?.menuId);
    if (!old) {
      bad.push('etalase: data baru tidak boleh ditambah');
      continue;
    }
    for (const k of new Set([...Object.keys(old), ...Object.keys(e)])) {
      if (k === 'soldQty' || k === 'totalSoldCost') continue;
      if (!same(old[k], e[k])) bad.push(`etalase: ${e.menuId}.${k} tidak boleh diubah`);
    }
    const dq = delta(old, e, 'soldQty');
    const allowed = usage.etalaseQty.get(e.menuId) || 0;
    if (dq < 0 || dq > allowed) bad.push(`etalase: soldQty ${e.menuId} tidak wajar`);
    const dc = delta(old, e, 'totalSoldCost');
    const unit = Math.max(Number(old.unitCostHPP) || 0, Number(curMenus.get(e.menuId)?.price) || 0);
    if (dc < 0 || dc > dq * unit + 1) bad.push(`etalase: totalSoldCost ${e.menuId} tidak wajar`);
  }
}

function checkCustomers(current, next, newOrders, pins, bad) {
  const byName = new Map();
  for (const o of newOrders) {
    const k = norm(o.customer);
    const v = byName.get(k) || { count: 0, total: 0, earned: 0, redeemable: 0 };
    v.count += 1;
    v.total += Number(o.total) || 0;
    v.earned += Math.floor((Number(o.total) || 0) / 1000);
    v.redeemable += Math.ceil((Number(o.discount) || 0) / 100);
    byName.set(k, v);
  }
  const cur = byKey(current.customers);
  for (const c of next.customers || []) {
    const old = cur.get(c.id);
    const own = byName.get(norm(c.name)) || { count: 0, total: 0, earned: 0, redeemable: 0 };
    const pts = Number(c.loyaltyPoints) || 0;
    if (!old) {
      // Pendaftaran akun baru atau pelanggan baru dari pesanan pertama.
      if (pts < 0 || pts > WELCOME_BONUS_POINTS + own.earned) bad.push(`customers: poin awal ${c.id} tidak wajar`);
      if ((Number(c.totalSpent) || 0) > own.total) bad.push(`customers: totalSpent ${c.id} tidak wajar`);
      if ((Number(c.visits) || 0) > own.count) bad.push(`customers: kunjungan ${c.id} tidak wajar`);
      continue;
    }
    if (pins.has(c.id)) bad.push(`customers: PIN ${c.id} hanya bisa diubah staf`);
    const oldPts = Number(old.loyaltyPoints) || 0;
    if (pts > oldPts + own.earned || pts < oldPts - own.redeemable) {
      bad.push(`customers: poin ${c.id} berubah tanpa pesanan yang sesuai`);
    }
    const dSpent = (Number(c.totalSpent) || 0) - (Number(old.totalSpent) || 0);
    if (dSpent < 0 || dSpent > own.total) bad.push(`customers: totalSpent ${c.id} tidak wajar`);
    const dVisits = (Number(c.visits) || 0) - (Number(old.visits) || 0);
    if (dVisits < 0 || dVisits > own.count) bad.push(`customers: kunjungan ${c.id} tidak wajar`);
    if (old.welcomeDiscountUsed && !c.welcomeDiscountUsed) bad.push(`customers: diskon member ${c.id} tidak bisa dipakai ulang`);
  }
}

function checkLedger(current, next, newOrders, bad) {
  const known = new Set((current.ledger || []).map((l) => l.id));
  const added = (next.ledger || []).filter((l) => !known.has(l.id));
  const totals = newOrders.filter((o) => o.paymentStatus === 'PAID').map((o) => o.total);
  for (const l of added) {
    const i = totals.indexOf(l.amount);
    if (i < 0 || l.category !== 'Penjualan Aplikasi') {
      bad.push(`ledger: ${l.id} tidak sesuai pesanan self-order`);
      continue;
    }
    totals.splice(i, 1);
  }
}

function checkLogs(current, next, bad) {
  for (const key of ['stockLogs', 'activityLogs']) {
    const cur = byKey(current[key]);
    let added = 0;
    for (const entry of next[key] || []) {
      const old = cur.get(entry?.id);
      if (!old) added += 1;
      else if (!same(old, entry)) bad.push(`${key}: catatan lama tidak boleh diubah`);
    }
    if (added > MAX_NEW_LOGS) bad.push(`${key}: terlalu banyak catatan baru sekaligus`);
  }
  for (const key of ['dsInsights', 'aiHistory']) {
    if (!same(current[key], next[key])) bad.push(`"${key}" tidak boleh diubah tanpa login staf`);
  }
}

/**
 * Batas NILAI untuk perubahan tanpa login staf: harga, total, diskon, poin, kas, dan stok harus
 * cocok dengan pesanan self-order yang benar-benar dikirim. Mengembalikan daftar pelanggaran.
 */
export function checkAnonymousValues(current, next, pins = new Map()) {
  const bad = [];
  const known = new Set((current.orders || []).map((o) => o.id));
  const newOrders = (next.orders || []).filter((o) => !known.has(o.id));
  for (const o of newOrders) checkNewOrder(o, current, bad);
  checkCounters(current, next, expectedUsage(newOrders, current), bad);
  checkCustomers(current, next, newOrders, pins, bad);
  checkLedger(current, next, newOrders, bad);
  checkLogs(current, next, bad);
  return [...new Set(bad)].slice(0, 10);
}

/** Pencocokan pelanggan untuk login: username, nama persis, atau nomor HP (bukan potongan nama). */
export function findCustomerCandidates(customers, identifier) {
  const q = norm(identifier);
  const digits = String(identifier || '').replace(/\D/g, '');
  if (!q) return [];
  return (customers || []).filter(
    (c) =>
      norm(c.username) === q ||
      norm(c.name) === q ||
      (digits.length >= 8 && String(c.phoneNormalized || '') === digits)
  );
}
