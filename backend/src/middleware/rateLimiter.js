const AppError = require('../utils/AppError');

/**
 * Lightweight sliding-window in-memory rate limiter for auth and AI endpoints.
 */
function createRateLimiter({ windowMs = 60_000, max = 30, keyPrefix = 'global' } = {}) {
  const hits = new Map();

  // Periodic cleanup to avoid unbounded memory growth
  const cleanupInterval = setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [key, timestamps] of hits.entries()) {
      const recent = timestamps.filter((ts) => ts > cutoff);
      if (recent.length === 0) {
        hits.delete(key);
      } else {
        hits.set(key, recent);
      }
    }
  }, Math.max(windowMs, 30_000));

  if (typeof cleanupInterval.unref === 'function') {
    cleanupInterval.unref();
  }

  return function rateLimitMiddleware(req, res, next) {
    const actorKey = req.user ? `user:${req.user.id}` : `ip:${req.ip || 'unknown'}`;
    const key = `${keyPrefix}:${actorKey}`;
    const now = Date.now();
    const cutoff = now - windowMs;

    const existing = (hits.get(key) || []).filter((ts) => ts > cutoff);
    if (existing.length >= max) {
      const retryAfterSec = Math.max(1, Math.ceil((existing[0] + windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return next(
        new AppError(
          `Too many requests. Please wait ${retryAfterSec}s before trying again.`,
          429,
          'RATE_LIMITED'
        )
      );
    }

    existing.push(now);
    hits.set(key, existing);
    return next();
  };
}

module.exports = { createRateLimiter };
