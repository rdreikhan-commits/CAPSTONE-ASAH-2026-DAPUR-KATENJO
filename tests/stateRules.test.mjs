import test from 'node:test';
import assert from 'node:assert/strict';
import { checkRoleChange, checkStateIntegrity, revMatches, stateRev } from '../server/stateRules.js';

const base = () => ({
  orders: [{ id: 'ORD-1', paymentStatus: 'PAID', items: [{ menuId: 'm1' }], total: 1000 }],
  ledger: [{ id: 'FIN-1', amount: 1000 }],
  menus: [{ id: 'm1' }],
  customers: [],
  employees: [],
  ingredients: [],
  suppliers: [],
});

test('state wajar lolos pemeriksaan', () => {
  assert.deepEqual(checkStateIntegrity(base()), []);
});

test('ID ganda, nominal negatif, dan pesanan lunas tanpa item ditolak', () => {
  const s = base();
  s.orders.push({ id: 'ORD-1', paymentStatus: 'PAID', items: [], total: 5 });
  s.ledger.push({ id: 'FIN-2', amount: -999999999 });
  const errors = checkStateIntegrity(s).join(' | ');
  assert.match(errors, /orders: ID ganda/);
  assert.match(errors, /FIN-2/);
  assert.match(errors, /tidak punya item/);
});

test('versi berubah bila isi berubah; If-Match dicocokkan', () => {
  const a = base();
  const rev = stateRev(a);
  assert.equal(stateRev(base()), rev);
  a.menus.push({ id: 'm2' });
  assert.notEqual(stateRev(a), rev);
  assert.equal(revMatches(`"${rev}"`, rev), true);
  assert.equal(revMatches(`W/"${rev}"`, rev), true);
  assert.equal(revMatches('"lain"', rev), false);
  assert.equal(revMatches(undefined, rev), true);
});

test('username pegawai ganda ditolak (huruf besar/kecil dianggap sama)', () => {
  const s = base();
  s.employees = [
    { id: 'e1', username: 'siti.waiters' },
    { id: 'e2', username: 'Siti.Waiters ' },
  ];
  const errs = checkStateIntegrity(s);
  assert.ok(errs.some((e) => e.includes('username ganda')), errs.join('|'));
});

test('username berbeda atau kosong tidak dianggap ganda', () => {
  const s = base();
  s.employees = [
    { id: 'e1', username: 'a.owner' },
    { id: 'e2', username: 'b.kasir' },
    { id: 'e3', username: '' },
    { id: 'e4' },
  ];
  assert.deepEqual(checkStateIntegrity(s), []);
});

// Open bill 2 porsi m1 (resep 13 g kopi per porsi).
const openBill = () => ({
  ...base(),
  orders: [{ id: 'ORD-9', paymentStatus: 'UNPAID', items: [{ menuId: 'm1', qty: 2 }], total: 2000 }],
  menus: [{ id: 'm1', soldCount: 10, recipe: [{ ingId: 'kopi', gram: 13 }] }],
  ingredients: [{ id: 'kopi', usedGram: 100 }],
  etalase: [],
});
const after = (soldCount, usedGram, orders) => {
  const s = openBill();
  s.menus[0].soldCount = soldCount;
  s.ingredients[0].usedGram = usedGram;
  if (orders) s.orders = orders;
  return s;
};

test('kasir boleh membatalkan open bill (hitungan stok turun sebesar pesanan)', () => {
  assert.deepEqual(checkRoleChange('KASIR', openBill(), after(8, 74, [])), []);
});

test('kasir boleh mengurangi 1 porsi di open bill', () => {
  const orders = [{ id: 'ORD-9', paymentStatus: 'UNPAID', items: [{ menuId: 'm1', qty: 1 }], total: 1000 }];
  assert.deepEqual(checkRoleChange('KASIR', openBill(), after(9, 87, orders)), []);
});

test('kasir tidak boleh menurunkan stok tanpa pembatalan', () => {
  assert.ok(checkRoleChange('KASIR', openBill(), after(8, 74)).length > 0);
});

test('kasir tidak boleh menurunkan stok lebih dari isi pesanan yang dibatalkan', () => {
  const errs = checkRoleChange('KASIR', openBill(), after(7, 50, []));
  assert.ok(errs.some((e) => e.includes('soldCount')), errs.join('|'));
  assert.ok(errs.some((e) => e.includes('usedGram')), errs.join('|'));
});

test('pesanan lunas yang dihapus tidak memberi jatah pengurangan stok', () => {
  const current = openBill();
  current.orders[0].paymentStatus = 'PAID';
  assert.ok(checkRoleChange('KASIR', current, after(8, 74, [])).length > 0);
});
