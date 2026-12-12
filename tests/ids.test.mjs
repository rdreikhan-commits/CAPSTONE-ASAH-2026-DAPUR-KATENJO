import assert from 'node:assert/strict';
import test from 'node:test';
import { nextSequentialId } from '../src/lib/ids.ts';

const ids = (...xs) => xs.map((id) => ({ id }));

test('ID pertama memakai angka dasar bila belum ada data sejenis', () => {
  assert.equal(nextSequentialId([], 'ORD', 105), 'ORD-105');
});

test('ID berikutnya = angka tertinggi + 1, bukan jumlah data', () => {
  assert.equal(nextSequentialId(ids('ORD-111'), 'ORD', 105), 'ORD-112');
});

test('membatalkan pesanan di tengah tidak membuat ID kembar (skenario L1)', () => {
  // ORD-112 dan ORD-113 dibuat, lalu ORD-112 dibatalkan: sisa hanya ORD-111 dan ORD-113
  const sisa = ids('ORD-113', 'ORD-111', '#ORD-206');
  const baru = nextSequentialId(sisa, 'ORD', 105);
  assert.equal(baru, 'ORD-114');
  assert.ok(!sisa.some((o) => o.id === baru));
});

test('ID berpola lain (seed #ORD-206, TRX-*) tidak mengacaukan urutan', () => {
  assert.equal(nextSequentialId(ids('#ORD-206', 'TRX-206'), 'ORD', 105), 'ORD-105');
  assert.equal(nextSequentialId(ids('FIN-313', 'TRX-201', 'FIN-335'), 'FIN', 302), 'FIN-336');
});

test('seratus ID berurutan tidak pernah kembar walau sebagian dihapus', () => {
  let list = [];
  for (let i = 0; i < 100; i += 1) {
    list.push({ id: nextSequentialId(list, 'FIN', 302) });
    if (i % 7 === 3) list.splice(Math.floor(list.length / 2), 1);
  }
  const all = list.map((x) => x.id);
  assert.equal(new Set(all).size, all.length);
});

test('prefix dengan karakter khusus tidak merusak pencocokan', () => {
  assert.equal(nextSequentialId(ids('A.B-7'), 'A.B', 1), 'A.B-8');
});
