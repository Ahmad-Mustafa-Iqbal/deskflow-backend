import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env.js';
import { Tenant } from '../models/Tenant.js';
import { User } from '../models/User.js';
import { RefreshToken } from '../models/RefreshToken.js';
import { AppError } from '../utils/AppError.js';
import { runWithoutTenant } from '../utils/tenantContext.js';

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function slugify(name) {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function parseExpiryToMs(expiresIn) {
  const match = String(expiresIn).match(/^(\d+)([smhd])$/);
  if (!match) return 7 * 24 * 60 * 60 * 1000;
  const val = Number(match[1]);
  const unit = match[2];
  const multipliers = { s: 1000, m: 60000, h: 3600000, d: 86400000 };
  return val * multipliers[unit];
}

async function issueTokenPair(user) {
  const accessToken = jwt.sign(
    {
      userId: String(user._id),
      tenantId: String(user.tenantId),
      role: user.role,
      email: user.email,
      name: user.name,
    },
    env.jwtAccessSecret,
    { expiresIn: env.jwtAccessExpiresIn }
  );

  const refreshToken = jwt.sign(
    {
      jti: uuidv4(),
      userId: String(user._id),
      tenantId: String(user.tenantId),
      type: 'refresh',
    },
    env.jwtRefreshSecret,
    { expiresIn: env.jwtRefreshExpiresIn }
  );

  const expiresAt = new Date(Date.now() + parseExpiryToMs(env.jwtRefreshExpiresIn));

  await RefreshToken.create({
    tenantId: user.tenantId,
    userId: user._id,
    tokenHash: hashToken(refreshToken),
    expiresAt,
  });

  return { accessToken, refreshToken };
}

export async function registerTenant({ companyName, slug, adminName, email, password }) {
  return runWithoutTenant(async () => {
    const finalSlug = slug || slugify(companyName);
    const existingTenant = await Tenant.findOne({ slug: finalSlug });
    if (existingTenant) {
      throw new AppError(409, 'TENANT_EXISTS', `Tenant with slug '${finalSlug}' already exists`);
    }

    const tenant = await Tenant.create({ name: companyName, slug: finalSlug });
    const passwordHash = await bcrypt.hash(password, 10);

    const admin = await User.create({
      tenantId: tenant._id,
      name: adminName,
      email,
      passwordHash,
      role: 'admin',
    });

    const tokens = await issueTokenPair(admin);

    return {
      tenant: { id: tenant._id, name: tenant.name, slug: tenant.slug },
      user: admin.toJSON(),
      ...tokens,
    };
  });
}

export async function login({ email, password, tenantSlug }) {
  return runWithoutTenant(async () => {
    let query = { email };
    if (tenantSlug) {
      const tenant = await Tenant.findOne({ slug: tenantSlug });
      if (!tenant) {
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
      }
      query.tenantId = tenant._id;
    }

    const users = await User.find(query).select('+passwordHash');
    if (users.length === 0) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }
    if (users.length > 1) {
      throw new AppError(400, 'TENANT_REQUIRED', 'Multiple tenants found for this email; please provide tenantSlug');
    }

    const user = users[0];
    const valid = await user.comparePassword(password);
    if (!valid) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    const tokens = await issueTokenPair(user);
    return {
      user: user.toJSON(),
      ...tokens,
    };
  });
}

export async function refreshAccessToken(refreshToken) {
  let decoded;
  try {
    decoded = jwt.verify(refreshToken, env.jwtRefreshSecret);
  } catch {
    throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Invalid or expired refresh token');
  }

  return runWithoutTenant(async () => {
    const tokenHash = hashToken(refreshToken);
    const stored = await RefreshToken.findOne({ tokenHash });

    if (!stored) {
      throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token not recognized');
    }
    if (stored.revokedAt) {
      // Token reuse detected: revoke all active refresh tokens for this user
      await RefreshToken.updateMany({ userId: stored.userId, revokedAt: null }, { revokedAt: new Date() });
      throw new AppError(401, 'REFRESH_TOKEN_REUSED', 'Refresh token has already been used or revoked');
    }
    if (stored.expiresAt <= new Date()) {
      throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token expired');
    }

    stored.revokedAt = new Date();
    await stored.save();

    const user = await User.findById(decoded.userId);
    if (!user) {
      throw new AppError(401, 'UNAUTHORIZED', 'User no longer exists');
    }

    const tokens = await issueTokenPair(user);
    return {
      user: user.toJSON(),
      ...tokens,
    };
  });
}

export async function logout(refreshToken) {
  return runWithoutTenant(async () => {
    const tokenHash = hashToken(refreshToken);
    const stored = await RefreshToken.findOne({ tokenHash });
    if (stored && !stored.revokedAt) {
      stored.revokedAt = new Date();
      await stored.save();
    }
  });
}
