import { getRedisClient, isRedisReady } from '../config/redis.js';
import { logger } from '../utils/logger.js';

export async function getCache(key) {
  if (!isRedisReady()) {
    return null;
  }
  try {
    const raw = await getRedisClient().get(key);
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    logger.warn('Redis getCache failed', { key, error: err.message });
    return null;
  }
}

export async function setCache(key, value, ttlSeconds = 60) {
  if (!isRedisReady()) {
    return;
  }
  try {
    await getRedisClient().set(key, JSON.stringify(value), { EX: ttlSeconds });
  } catch (err) {
    logger.warn('Redis setCache failed', { key, error: err.message });
  }
}

export async function invalidateTenantTicketCache(tenantId) {
  if (!isRedisReady()) {
    return;
  }
  const client = getRedisClient();
  const tid = String(tenantId);
  try {
    const keysToDelete = [`stats:${tid}`];
    for await (const key of client.scanIterator({ MATCH: `tickets:${tid}:*`, COUNT: 100 })) {
      keysToDelete.push(key);
    }
    if (keysToDelete.length > 0) {
      await client.del(keysToDelete);
    }
  } catch (err) {
    logger.warn('Redis cache invalidation failed', { tenantId: tid, error: err.message });
  }
}
