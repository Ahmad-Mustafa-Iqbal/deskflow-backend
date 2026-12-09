import { isMongoReady } from '../config/db.js';
import { checkRedisHealth } from '../config/redis.js';
import { checkKafkaHealth } from '../config/kafka.js';

export function liveness(_req, res) {
  res.status(200).json({
    status: 'ok',
    uptime: Math.floor(process.uptime()),
  });
}

export async function readiness(_req, res) {
  const mongoUp = isMongoReady();
  const [redisUp, kafkaUp] = await Promise.all([checkRedisHealth(), checkKafkaHealth()]);

  let status = 'ok';
  let httpStatus = 200;

  if (!mongoUp) {
    status = 'down';
    httpStatus = 503;
  } else if (!redisUp || !kafkaUp) {
    status = 'degraded';
    httpStatus = 200;
  }

  res.status(httpStatus).json({
    status,
    dependencies: {
      mongodb: mongoUp ? 'up' : 'down',
      redis: redisUp ? 'up' : 'down',
      kafka: kafkaUp ? 'up' : 'down',
    },
  });
}
