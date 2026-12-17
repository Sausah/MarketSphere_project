import crypto from 'node:crypto';
import type { UserRole } from '@marketsphere/shared';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '../config/env.js';

export interface AccessTokenPayload {
  sub: string;
  email: string;
  role: UserRole;
  type: 'access';
}

export interface RefreshTokenPayload {
  sub: string;
  jti: string;
  type: 'refresh';
}

export function signAccessToken(user: { id: string; email: string; role: UserRole }): string {
  const payload: AccessTokenPayload = {
    sub: user.id,
    email: user.email,
    role: user.role,
    type: 'access',
  };

  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as SignOptions['expiresIn'],
  });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
  if (decoded.type !== 'access' || !decoded.sub || !decoded.role) {
    throw new Error('Invalid access token payload');
  }
  return decoded;
}

export function signRefreshToken(userId: string, tokenId = crypto.randomUUID()): string {
  const payload: RefreshTokenPayload = {
    sub: userId,
    jti: tokenId,
    type: 'refresh',
  };

  return jwt.sign(payload, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN as SignOptions['expiresIn'],
  });
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  const decoded = jwt.verify(token, env.JWT_REFRESH_SECRET) as RefreshTokenPayload;
  if (decoded.type !== 'refresh' || !decoded.sub || !decoded.jti) {
    throw new Error('Invalid refresh token payload');
  }
  return decoded;
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function computeRefreshExpiryDate(now = new Date()): Date {
  const match = /^(\d+)([smhd])$/.exec(env.JWT_REFRESH_EXPIRES_IN.trim());
  const multipliers: Record<string, number> = {
    s: 1000,
    m: 60_000,
    h: 3_600_000,
    d: 86_400_000,
  };

  if (!match || !match[1] || !match[2]) {
    return new Date(now.getTime() + 7 * 86_400_000);
  }

  const amount = Number(match[1]);
  const unitMs = multipliers[match[2]] ?? 86_400_000;
  return new Date(now.getTime() + amount * unitMs);
}
