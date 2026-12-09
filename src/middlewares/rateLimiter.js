import { getRedisClient, isRedisReady } from '../config/redis.js';
import { AppError } from '../utils/AppError.js';

const WINDOW_SECONDS = 60;
const MAX_ATTEMPTS = 5;

export async function loginRateLimiter(req, res, next) {
  if (!isRedisReady()) {
    return next();
  }

  const client = getRedisClient();
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  const email = String(req.body?.email || 'unknown').toLowerCase().trim();
  const key = `rl:login:${ip}:${email}`;

  try {
    const count = await client.incr(key);
    if (count === 1) {
      await client.expire(key, WINDOW_SECONDS);
    }

    if (count > MAX_ATTEMPTS) {
      let ttl = await client.ttl(key);
      if (ttl < 1) ttl = WINDOW_SECONDS;
      res.setHeader('Retry-After', String(ttl));
      return next(new AppError(429, 'RATE_LIMIT_EXCEEDED', 'Too many login attempts. Please try again later.'));
    }
  } catch {
    // Resilience: bypass rate limiter if Redis errors mid-request
  }

  return next();
}
