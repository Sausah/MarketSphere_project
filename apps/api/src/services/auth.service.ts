import {
  ConflictError,
  NotFoundError,
  UnauthorizedError,
  type AuthResponse,
  type AuthTokens,
  type AuthUser,
  type LoginInput,
  type RegisterInput,
} from '@marketsphere/shared';
import { env } from '../config/env.js';
import type { DbTxClient, DbUserRecord, MarketplaceDb } from '../lib/db.js';
import {
  computeRefreshExpiryDate,
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../lib/jwt.js';
import { hashPassword, verifyPassword } from '../lib/password.js';

function toAuthUser(user: DbUserRecord): AuthUser {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    isActive: user.isActive,
    createdAt: user.createdAt.toISOString(),
  };
}

async function issueTokensForUser(
  tx: DbTxClient,
  user: DbUserRecord,
): Promise<{
  tokens: AuthTokens;
  tokenRecordId: string;
}> {
  const accessToken = signAccessToken({ id: user.id, email: user.email, role: user.role });
  const refreshToken = signRefreshToken(user.id);
  const tokenHash = hashToken(refreshToken);

  const created = await tx.createRefreshToken({
    tokenHash,
    userId: user.id,
    expiresAt: computeRefreshExpiryDate(),
  });

  return {
    tokenRecordId: created.id,
    tokens: {
      accessToken,
      refreshToken,
      tokenType: 'Bearer',
      expiresIn: env.JWT_ACCESS_EXPIRES_IN,
    },
  };
}

export class AuthService {
  constructor(private readonly db: MarketplaceDb) {}

  async register(input: RegisterInput): Promise<AuthResponse> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const passwordHash = await hashPassword(input.password);

    return this.db.transaction(async (tx) => {
      const existing = await tx.findUserByEmail(normalizedEmail);
      if (existing) {
        throw new ConflictError('An account with this email already exists');
      }

      const user = await tx.createUser({
        email: normalizedEmail,
        passwordHash,
        fullName: input.fullName.trim(),
        role: input.role,
      });

      const { tokens } = await issueTokensForUser(tx, user);
      return { user: toAuthUser(user), tokens };
    });
  }

  async login(input: LoginInput): Promise<AuthResponse> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const user = await this.db.findUserByEmail(normalizedEmail);

    if (!user || !user.isActive) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const passwordMatches = await verifyPassword(input.password, user.passwordHash);
    if (!passwordMatches) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const { tokens } = await issueTokensForUser(this.db, user);
    return { user: toAuthUser(user), tokens };
  }

  async refresh(rawRefreshToken: string): Promise<AuthResponse> {
    let payload: { sub: string };
    try {
      payload = verifyRefreshToken(rawRefreshToken);
    } catch {
      throw new UnauthorizedError('Invalid or expired refresh token');
    }

    const tokenHash = hashToken(rawRefreshToken);

    const outcome = await this.db.transaction(async (tx) => {
      const existing = await tx.findRefreshTokenByHash(tokenHash);
      if (!existing) {
        return { kind: 'invalid' as const };
      }

      if (existing.revokedAt) {
        return { kind: 'reuse_detected' as const, userId: existing.userId };
      }

      if (existing.expiresAt.getTime() <= Date.now()) {
        await tx.revokeRefreshToken(existing.id);
        return { kind: 'expired' as const };
      }

      const user = await tx.findUserById(payload.sub);
      if (!user || !user.isActive) {
        return { kind: 'unavailable' as const };
      }

      const { tokens, tokenRecordId } = await issueTokensForUser(tx, user);
      await tx.revokeRefreshToken(existing.id, tokenRecordId);

      return { kind: 'ok' as const, response: { user: toAuthUser(user), tokens } };
    });

    if (outcome.kind === 'reuse_detected') {
      // Execute outside the rotation transaction so revocation persists instead of rolling back.
      await this.db.revokeAllUserRefreshTokens(outcome.userId);
      throw new UnauthorizedError('Refresh token reuse detected; all sessions revoked');
    }

    if (outcome.kind === 'invalid') {
      throw new UnauthorizedError('Refresh token not recognized');
    }

    if (outcome.kind === 'expired') {
      throw new UnauthorizedError('Refresh token has expired');
    }

    if (outcome.kind === 'unavailable') {
      throw new UnauthorizedError('Account is unavailable');
    }

    return outcome.response;
  }

  async logout(rawRefreshToken: string): Promise<void> {
    const tokenHash = hashToken(rawRefreshToken);
    const existing = await this.db.findRefreshTokenByHash(tokenHash);
    if (existing && !existing.revokedAt) {
      await this.db.revokeRefreshToken(existing.id);
    }
  }

  async getProfile(userId: string): Promise<AuthUser> {
    const user = await this.db.findUserById(userId);
    if (!user) {
      throw new NotFoundError('User not found');
    }
    return toAuthUser(user);
  }
}
