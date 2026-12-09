import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import { runWithTenant } from '../utils/tenantContext.js';

export function authenticate(req, _res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(new AppError(401, 'UNAUTHORIZED', 'Missing or invalid authorization header'));
  }

  const token = authHeader.slice(7).trim();
  try {
    const decoded = jwt.verify(token, env.jwtAccessSecret);
    if (!decoded.userId || !decoded.tenantId || !decoded.role) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Invalid token payload'));
    }

    req.user = {
      userId: String(decoded.userId),
      tenantId: String(decoded.tenantId),
      role: decoded.role,
      email: decoded.email,
      name: decoded.name,
    };

    return runWithTenant(decoded.tenantId, () => next());
  } catch {
    return next(new AppError(401, 'UNAUTHORIZED', 'Invalid or expired access token'));
  }
}
