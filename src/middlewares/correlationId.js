import { v4 as uuidv4 } from 'uuid';

export function correlationIdMiddleware(req, res, next) {
  const correlationId = req.headers['x-correlation-id'] || uuidv4();
  req.correlationId = String(correlationId);
  res.setHeader('X-Correlation-Id', req.correlationId);
  next();
}
