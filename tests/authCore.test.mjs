import test from 'node:test';
import assert from 'node:assert/strict';
import { createLoginGuard, signToken, TOKEN_TTL_MS, verifyToken } from '../server/auth.js';

const SECRET = 'rahasia-uji';
const t0 = 1_700_000_000_000;

test('token sah sebelum 12 jam, kedaluwarsa tepat pada batasnya', () => {
  const token = signToken({ id: 'emp_1' }, SECRET, t0);
  assert.equal(verifyToken(token, SECRET, t0)?.id, 'emp_1');
  assert.equal(verifyToken(token, SECRET, t0 + TOKEN_TTL_MS - 1)?.id, 'emp_1', '1 ms sebelum batas');
  assert.equal(verifyToken(token, SECRET, t0 + TOKEN_TTL_MS), null, 'tepat di batas');
  assert.equal(verifyToken(token, SECRET, t0 + TOKEN_TTL_MS + 3_600_000), null, '1 jam setelah batas');
});

test('token ditolak bila kunci berbeda atau isi diubah', () => {
  const token = signToken({ id: 'emp_1', role: 'KASIR' }, SECRET, t0);
  assert.equal(verifyToken(token, 'kunci-lain', t0), null);
  const [body, sig] = token.split('.');
  const forged = Buffer.from(JSON.stringify({ id: 'emp_1', role: 'PEMILIK', exp: t0 + TOKEN_TTL_MS })).toString('base64url');
  assert.equal(verifyToken(`${forged}.${sig}`, SECRET, t0), null, 'peran dinaikkan');
  assert.equal(verifyToken(`${body}.${sig}.x`, SECRET, t0), null);
  assert.equal(verifyToken('', SECRET, t0), null);
  assert.equal(verifyToken(undefined, SECRET, t0), null);
});

test('kunci login: terkunci setelah 5 gagal, terbuka sendiri setelah 5 menit', () => {
  let now = t0;
  const guard = createLoginGuard({ maxFails: 5, lockMs: 5 * 60_000, now: () => now });
  for (let i = 0; i < 4; i++) guard.fail('ip|u');
  assert.equal(guard.lockedFor('ip|u'), 0, '4 gagal belum terkunci');
  guard.fail('ip|u');
  assert.equal(guard.lockedFor('ip|u'), 300, '5 gagal = terkunci 300 detik');
  now += 4 * 60_000;
  assert.equal(guard.lockedFor('ip|u'), 60, 'sisa 60 detik');
  now += 60_000;
  assert.equal(guard.lockedFor('ip|u'), 0, 'terbuka setelah 5 menit');
  guard.fail('ip|u');
  assert.equal(guard.lockedFor('ip|u'), 0, 'hitungan gagal mulai dari nol lagi');
});

test('kunci login: akun lain tidak terpengaruh, login sukses menghapus hitungan', () => {
  const guard = createLoginGuard({ maxFails: 3 });
  for (let i = 0; i < 3; i++) guard.fail('ip|a');
  assert.ok(guard.lockedFor('ip|a') > 0);
  assert.equal(guard.lockedFor('ip|b'), 0);
  const g2 = createLoginGuard({ maxFails: 3 });
  g2.fail('k'); g2.fail('k'); g2.succeed('k'); g2.fail('k'); g2.fail('k');
  assert.equal(g2.lockedFor('k'), 0, 'hitungan direset oleh login sukses');
});
