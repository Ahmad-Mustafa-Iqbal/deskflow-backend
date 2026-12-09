import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { correlationIdMiddleware } from './middlewares/correlationId.js';
import { requestLoggerMiddleware } from './middlewares/requestLogger.js';
import { notFoundHandler, errorHandler } from './middlewares/errorHandler.js';
import healthRoutes from './routes/health.routes.js';
import apiV1Routes from './routes/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApp() {
  const app = express();

  app.use(
    helmet({
      contentSecurityPolicy: false,
    })
  );
  app.use(cors());
  app.use(express.json());
  app.use(correlationIdMiddleware);
  app.use(requestLoggerMiddleware);

  // Serve minimal socket test HTML page
  app.use(express.static(path.resolve(__dirname, '../public')));

  app.use('/health', healthRoutes);
  app.use('/api/v1', apiV1Routes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
