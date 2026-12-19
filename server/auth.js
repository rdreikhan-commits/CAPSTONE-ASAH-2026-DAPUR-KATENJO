// Autentikasi staf: PIN di-hash (scrypt + salt per akun) dan sesi berupa JWT HS256 (header.payload.signature), ditandatangani dengan AUTH_SECRET.
// Tanpa dependensi tambahan (hanya node:crypto).
import { createHmac, randomBytes, scrypt, scryptSync, timingSafeEqual } from 'node:crypto';

export const PIN_PATTERN = /^\d{4}$/;
export const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 jam

const SCRYPT_KEYLEN = 32;

/** Hash PIN: "scrypt$<salt hex>$<hash hex>". */
export function hashPin(pin, salt = randomBytes(16)) {
  const hash = scryptSync(String(pin), salt, SCRYPT_KEYLEN);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

/** Bandingkan PIN dengan hash tersimpan (waktu tetap). Asinkron agar tidak memblokir server. */
export function verifyPin(pin, stored) {
  return new Promise((resolve) => {
    const parts = typeof stored === 'string' ? stored.split('$') : [];
    if (parts.length !== 3 || parts[0] !== 'scrypt') return resolve(false);
    let salt;
    let expected;
    try {
      salt = Buffer.from(parts[1], 'hex');
      expected = Buffer.from(parts[2], 'hex');
    } catch {
      return resolve(false);
    }
    scrypt(String(pin), salt, SCRYPT_KEYLEN, (err, derived) => {
      if (err || derived.length !== expected.length) return resolve(false);
      resolve(timingSafeEqual(derived, expected));
    });
  });
}

const b64 = (buf) => Buffer.from(buf).toString('base64url');
const JWT_HEADER = { alg: 'HS256', typ: 'JWT' };

export function signToken(payload, secret, now = Date.now()) {
  const claims = {
    // jti = nomor unik token, supaya satu token bisa dicabut (logout) tanpa memengaruhi token lain.
    jti: randomBytes(12).toString('base64url'),
    ...payload,
    iat: Math.floor(now / 1000),
    exp: Math.floor((now + TOKEN_TTL_MS) / 1000),
  };
  const signingInput = `${b64(JSON.stringify(JWT_HEADER))}.${b64(JSON.stringify(claims))}`;
  const sig = createHmac('sha256', secret).update(signingInput).digest('base64url');
  return `${signingInput}.${sig}`;
}

/**
 * Memeriksa JWT HS256. Mengembalikan payload bila tanda tangan sah dan belum kedaluwarsa, selain itu null.
 * Algoritma dikunci ke HS256: header lain (termasuk "none") ditolak.
 */
export function verifyToken(token, secret, now = Date.now()) {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [head, body, sig] = parts;
  if (!head || !body || !sig) return null;
  try {
    const header = JSON.parse(Buffer.from(head, 'base64url').toString('utf8'));
    if (!header || header.alg !== JWT_HEADER.alg || header.typ !== JWT_HEADER.typ) return null;
    const expected = createHmac('sha256', secret).update(`${head}.${body}`).digest();
    const given = Buffer.from(sig, 'base64url');
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    // exp dalam detik (standar JWT); `now` dalam milidetik.
    if (!payload || typeof payload.exp !== 'number' || payload.exp * 1000 <= now) return null;
    return payload;
  } catch {
    return null;
  }
}

/** Pembatas percobaan login per akun: terlalu banyak gagal -> dikunci sementara. */
export function createLoginGuard({ maxFails = 5, lockMs = 5 * 60_000, now = Date.now } = {}) {
  const fails = new Map(); // kunci -> { count, lockedUntil }
  return {
    /** Detik tersisa bila terkunci, selain itu 0. */
    lockedFor(key) {
      const e = fails.get(key);
      if (!e || !e.lockedUntil) return 0;
      const left = e.lockedUntil - now();
      if (left <= 0) {
        fails.delete(key);
        return 0;
      }
      return Math.ceil(left / 1000);
    },
    fail(key) {
      const e = fails.get(key) || { count: 0, lockedUntil: 0 };
      e.count += 1;
      if (e.count >= maxFails) e.lockedUntil = now() + lockMs;
      fails.set(key, e);
    },
    succeed(key) {
      fails.delete(key);
    },
  };
}
