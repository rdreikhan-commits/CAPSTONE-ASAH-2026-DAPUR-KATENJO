import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidCustomerPin,
  normalizePhone,
  hasDuplicatePhone,
  uniqueUsername,
} from '../src/lib/customerRules.ts';

test('PIN harus tepat 4 angka', () => {
  assert.equal(isValidCustomerPin('4821'), true);
  for (const bad of ['', '12', '123', '12345', 'abcd', '12a4', '12 4']) {
    assert.equal(isValidCustomerPin(bad), false, `"${bad}" harus ditolak`);
  }
});

test('nomor HP dinormalkan dan dicek duplikat; nama kembar tidak jadi masalah', () => {
  const customers = [{ phoneNormalized: '081234567890' }, {}];
  assert.equal(hasDuplicatePhone(customers, normalizePhone('0812-3456-7890')), true);
  assert.equal(hasDuplicatePhone(customers, normalizePhone('081999999999')), false);
});

test('username kembar diberi akhiran angka', () => {
  const customers = [{ username: 'budi.santoso' }, { username: 'budi.santoso.2' }];
  assert.equal(uniqueUsername(customers, 'Andi Wijaya'), 'andi.wijaya');
  assert.equal(uniqueUsername(customers, 'Budi  Santoso'), 'budi.santoso.3');
});

import { isAnonymousCustomerName } from '../src/lib/customerRules.ts';

test('nama tamu umum dikenali, nama asli tidak', () => {
  for (const n of ['Pelanggan Meja', ' pelanggan walk-in ', '', 'Tamu']) {
    assert.equal(isAnonymousCustomerName(n), true, n);
  }
  assert.equal(isAnonymousCustomerName('Budi Santoso'), false);
});
