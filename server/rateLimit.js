// Pembatas laju sederhana di memori (tanpa dependensi). Dipakai untuk endpoint chat, karena tiap pesan
// bisa memanggil model berbayar. Data hilang saat server restart, itu cukup untuk satu proses.

/**
 * @param {{windowMs?: number, max?: number, now?: () => number, message?: string}} options
 * @returns Express middleware: balas 429 + Retry-After bila IP melebihi `max` permintaan per `windowMs`.
 */
export function createRateLimiter({ windowMs = 60_000, max = 12, now = Date.now, message } = {}) {
  const hits = new Map(); // ip -> { count, resetAt }
  let nextSweep = now() + windowMs;

  return function rateLimit(req, res, next) {
    const t = now();
    if (t >= nextSweep) {
      // buang IP yang jendelanya sudah lewat supaya Map tidak membengkak
      for (const [ip, entry] of hits) if (entry.resetAt <= t) hits.delete(ip);
      nextSweep = t + windowMs;
    }

    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    let entry = hits.get(ip);
    if (!entry || entry.resetAt <= t) {
      entry = { count: 0, resetAt: t + windowMs };
      hits.set(ip, entry);
    }
    entry.count += 1;

    if (entry.count > max) {
      const retryAfter = Math.max(1, Math.ceil((entry.resetAt - t) / 1000));
      res.set('Retry-After', String(retryAfter));
      return res.status(429).json({
        ok: false,
        error: message || `Terlalu banyak pesan. Coba lagi dalam ${retryAfter} detik.`,
      });
    }
    next();
  };
}
