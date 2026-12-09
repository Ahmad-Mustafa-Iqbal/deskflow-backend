import { logger } from '../utils/logger.js';

export function requestLoggerMiddleware(req, res, next) {
  const start = Date.now();
  res.on('finish', () => {
    logger.info('HTTP request', {
      correlationId: req.correlationId,
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      durationMs: Date.now() - start,
      tenantId: req.user?.tenantId || null,
      userId: req.user?.userId || null,
    });
  });
  next();
}
