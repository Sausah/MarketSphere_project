import { ForbiddenError, UnauthorizedError, type UserRole } from '@marketsphere/shared';
import type { NextFunction, Request, Response } from 'express';
import { verifyAccessToken } from '../lib/jwt.js';
import type { AuthenticatedUser } from '../types/express.js';

export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.header('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next(new UnauthorizedError('Missing or malformed Authorization header'));
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    next(new UnauthorizedError('Missing access token'));
    return;
  }

  try {
    const payload = verifyAccessToken(token);
    req.user = {
      id: payload.sub,
      email: payload.email,
      role: payload.role,
    };
    next();
  } catch {
    next(new UnauthorizedError('Invalid or expired access token'));
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new UnauthorizedError('Authentication required'));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(new ForbiddenError(`Role ${req.user.role} is not permitted to access this resource`));
      return;
    }

    next();
  };
}

export function assertSellerOwnership(actor: AuthenticatedUser, ownerUserId: string): void {
  if (actor.role !== 'ADMIN' && actor.id !== ownerUserId) {
    throw new ForbiddenError('You do not own this seller resource');
  }
}
