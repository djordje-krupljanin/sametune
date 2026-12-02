// Tiny in-memory rate limiter (per IP address, fixed time window). No extra packages needed.
// Good enough for one server; with several servers you'd keep the counters in a shared store.

export function rateLimit({ windowMs, max, message = 'Too many requests. Please wait a moment and try again.' }) {
  const hits = new Map(); // ip -> { count, resetAt }

  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [ip, entry] of hits) if (entry.resetAt <= now) hits.delete(ip);
  }, windowMs);
  sweep.unref();

  return (req, res, next) => {
    const now = Date.now();
    const ip = req.ip || 'unknown';
    let entry = hits.get(ip);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(ip, entry);
    }
    entry.count++;
    if (entry.count > max) {
      res.set('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
      return res.status(429).type('text').send(message);
    }
    next();
  };
}
