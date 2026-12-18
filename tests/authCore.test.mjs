import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createLoginGuard, signToken, TOKEN_TTL_MS, verifyToken } from '../server/auth.js';

const SECRET = 'rahasia-uji';
const t0 = 1_700_000_000_000;

test('token sah sebelum 12 jam, kedaluwarsa tepat pada batasnya', () => {
  const token = signToken({ sub: 'emp_1' }, SECRET, t0);
  assert.equal(verifyToken(token, SECRET, t0)?.sub, 'emp_1');
  assert.equal(verifyToken(token, SECRET, t0 + TOKEN_TTL_MS - 1)?.sub, 'emp_1', '1 ms sebelum batas');
  assert.equal(verifyToken(token, SECRET, t0 + TOKEN_TTL_MS), null, 'tepat di batas');
  assert.equal(verifyToken(token, SECRET, t0 + TOKEN_TTL_MS + 3_600_000), null, '1 jam setelah batas');
});

test('token berbentuk JWT standar HS256 dan cocok dengan perhitungan HMAC mandiri', () => {
  const token = signToken({ sub: 'emp_1', role: 'KASIR' }, SECRET, t0);
  const parts = token.split('.');
  assert.equal(parts.length, 3, 'header.payload.signature');
  const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString());
  assert.deepEqual(header, { alg: 'HS256', typ: 'JWT' });
  const claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString());
  assert.equal(claims.sub, 'emp_1');
  assert.equal(claims.iat, t0 / 1000, 'iat dalam detik');
  assert.equal(claims.exp, (t0 + TOKEN_TTL_MS) / 1000, 'exp dalam detik');
  const expectedSig = createHmac('sha256', SECRET).update(`${parts[0]}.${parts[1]}`).digest('base64url');
  assert.equal(parts[2], expectedSig, 'tanda tangan sama dengan HMAC-SHA256 standar');
});

test('token ditolak bila kunci berbeda atau isi diubah', () => {
  const token = signToken({ sub: 'emp_1', role: 'KASIR' }, SECRET, t0);
  assert.equal(verifyToken(token, 'kunci-lain', t0), null);
  const [head, , sig] = token.split('.');
  const forged = Buffer.from(JSON.stringify({ sub: 'emp_1', role: 'PEMILIK', exp: (t0 + TOKEN_TTL_MS) / 1000 })).toString('base64url');
  assert.equal(verifyToken(`${head}.${forged}.${sig}`, SECRET, t0), null, 'peran dinaikkan');
  assert.equal(verifyToken(`${token}.x`, SECRET, t0), null, 'bagian berlebih');
  assert.equal(verifyToken('', SECRET, t0), null);
  assert.equal(verifyToken(undefined, SECRET, t0), null);
});

test('token ditolak bila algoritma bukan HS256 (alg none, HS512, format lama)', () => {
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const claims = enc({ sub: 'emp_1', role: 'PEMILIK', exp: (t0 + TOKEN_TTL_MS) / 1000 });
  assert.equal(verifyToken(`${enc({ alg: 'none', typ: 'JWT' })}.${claims}.`, SECRET, t0), null, 'alg none tanpa tanda tangan');
  const noneHead = enc({ alg: 'none', typ: 'JWT' });
  const sigNone = createHmac('sha256', SECRET).update(`${noneHead}.${claims}`).digest('base64url');
  assert.equal(verifyToken(`${noneHead}.${claims}.${sigNone}`, SECRET, t0), null, 'alg none dengan tanda tangan');
  const h512 = enc({ alg: 'HS512', typ: 'JWT' });
  const sig512 = createHmac('sha256', SECRET).update(`${h512}.${claims}`).digest('base64url');
  assert.equal(verifyToken(`${h512}.${claims}.${sig512}`, SECRET, t0), null, 'alg HS512 ditolak');
  const bodyLama = Buffer.from(JSON.stringify({ sub: 'emp_1', exp: t0 + TOKEN_TTL_MS })).toString('base64url');
  const sigLama = createHmac('sha256', SECRET).update(bodyLama).digest('base64url');
  assert.equal(verifyToken(`${bodyLama}.${sigLama}`, SECRET, t0), null, 'format token lama (2 bagian) tidak berlaku');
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
