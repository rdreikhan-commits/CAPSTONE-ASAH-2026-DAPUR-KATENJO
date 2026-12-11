import test from 'node:test';
import assert from 'node:assert/strict';
import { createRateLimiter } from '../server/rateLimit.js';

function fakeRes() {
  return {
    code: 200,
    headers: {},
    body: null,
    set(k, v) { this.headers[k] = v; return this; },
    status(c) { this.code = c; return this; },
    json(b) { this.body = b; return this; },
  };
}

function hit(limiter, ip) {
  const res = fakeRes();
  let passed = false;
  limiter({ ip }, res, () => { passed = true; });
  return { passed, res };
}

test('permintaan di bawah batas lolos, yang melebihi ditolak 429 dengan Retry-After', () => {
  let t = 1_000_000;
  const limiter = createRateLimiter({ windowMs: 60_000, max: 3, now: () => t });
  for (let i = 0; i < 3; i++) assert.equal(hit(limiter, '1.1.1.1').passed, true);
  t += 10_000;
  const blocked = hit(limiter, '1.1.1.1');
  assert.equal(blocked.passed, false);
  assert.equal(blocked.res.code, 429);
  assert.equal(blocked.res.body.ok, false);
  assert.equal(blocked.res.headers['Retry-After'], '50');
});

test('tiap IP dihitung sendiri-sendiri', () => {
  const limiter = createRateLimiter({ max: 1, now: () => 5 });
  assert.equal(hit(limiter, 'a').passed, true);
  assert.equal(hit(limiter, 'b').passed, true);
  assert.equal(hit(limiter, 'a').passed, false);
});

test('jendela baru dimulai setelah waktunya lewat', () => {
  let t = 0;
  const limiter = createRateLimiter({ windowMs: 1000, max: 1, now: () => t });
  assert.equal(hit(limiter, 'a').passed, true);
  assert.equal(hit(limiter, 'a').passed, false);
  t = 1001;
  assert.equal(hit(limiter, 'a').passed, true);
});
