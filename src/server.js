import http from 'node:http';
import { env } from './config/env.js';
import { connectMongo } from './config/db.js';
import { connectRedis } from './config/redis.js';
import { connectKafkaProducer } from './config/kafka.js';
import { createApp } from './app.js';
import { initSocketIO } from './sockets/index.js';
import { logger } from './utils/logger.js';

async function bootstrap() {
  await connectMongo();

  const app = createApp();
  const server = http.createServer(app);
  initSocketIO(server);

  server.listen(env.port, () => {
    logger.info('DeskFlow API server listening', { port: env.port, env: env.nodeEnv });
  });

  // Connect optional/resilient dependencies without blocking server startup
  connectRedis().catch(() => {});
  connectKafkaProducer().catch(() => {});
}

bootstrap().catch((err) => {
  logger.error('Failed to start DeskFlow server', { error: err.message, stack: err.stack });
  process.exit(1);
});
