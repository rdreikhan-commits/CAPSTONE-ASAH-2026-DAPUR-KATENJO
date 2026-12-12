import test from 'node:test';
import assert from 'node:assert/strict';
import { checkStateIntegrity, revMatches, stateRev } from '../server/stateRules.js';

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
