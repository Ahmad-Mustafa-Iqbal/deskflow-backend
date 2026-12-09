import { createClient } from 'redis';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

let redisClient = null;
let redisConnected = false;

export function getRedisClient() {
  return redisClient;
}

export function isRedisReady() {
  return Boolean(redisClient && redisClient.isReady && redisConnected);
}

export async function connectRedis() {
  redisClient = createClient({
    url: env.redisUrl,
    disableOfflineQueue: true,
    socket: {
      connectTimeout: 2000,
      reconnectStrategy: (retries) => Math.min(retries * 500, 5000),
    },
  });

  redisClient.on('ready', () => {
    redisConnected = true;
    logger.info('Redis connected');
  });

  redisClient.on('end', () => {
    redisConnected = false;
    logger.warn('Redis connection closed');
  });

  redisClient.on('error', (err) => {
    redisConnected = false;
    logger.warn('Redis error (API will continue in degraded mode)', { error: err.message });
  });

  try {
    await redisClient.connect();
  } catch (err) {
    redisConnected = false;
    logger.warn('Initial Redis connection failed (API will bypass cache/rate-limit)', { error: err.message });
  }
}

export async function checkRedisHealth() {
  if (!redisClient || !redisClient.isReady) {
    return false;
  }
  try {
    const pong = await Promise.race([
      redisClient.ping(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Redis ping timeout')), 1000)),
    ]);
    return pong === 'PONG';
  } catch {
    return false;
  }
}
