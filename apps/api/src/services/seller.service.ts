import {
  ConflictError,
  NotFoundError,
  type OnboardSellerInput,
  type SellerProfile,
  type SellerStatus,
  type UpdateSellerInput,
} from '@marketsphere/shared';
import type { DbSellerProfileRecord, MarketplaceDb } from '../lib/db.js';
import { assertSellerOwnership } from '../middleware/auth.js';
import type { AuthenticatedUser } from '../types/express.js';

function toSellerProfile(record: DbSellerProfileRecord): SellerProfile {
  return {
    id: record.id,
    userId: record.userId,
    storeName: record.storeName,
    slug: record.slug,
    description: record.description,
    status: record.status,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

export class SellerService {
  constructor(private readonly db: MarketplaceDb) {}

  async onboardSeller(userId: string, input: OnboardSellerInput): Promise<SellerProfile> {
    return this.db.transaction(async (tx) => {
      const user = await tx.findUserById(userId);
      if (!user || !user.isActive) {
        throw new NotFoundError('User account not found');
      }

      const existingForUser = await tx.findSellerByUserId(userId);
      if (existingForUser) {
        throw new ConflictError('User already has a seller profile');
      }

      const existingSlug = await tx.findSellerBySlug(input.slug);
      if (existingSlug) {
        throw new ConflictError('Seller store slug is already taken');
      }

      const profile = await tx.createSellerProfile({
        userId,
        storeName: input.storeName,
        slug: input.slug,
        description: input.description,
      });

      if (user.role === 'BUYER') {
        await tx.updateUserRole(userId, 'SELLER');
      }

      return toSellerProfile(profile);
    });
  }

  async getMySellerProfile(userId: string): Promise<SellerProfile> {
    const profile = await this.db.findSellerByUserId(userId);
    if (!profile) {
      throw new NotFoundError('Seller profile not found');
    }
    return toSellerProfile(profile);
  }

  async updateSellerProfile(
    actor: AuthenticatedUser,
    targetUserId: string,
    input: UpdateSellerInput,
  ): Promise<SellerProfile> {
    const profile = await this.db.findSellerByUserId(targetUserId);
    if (!profile) {
      throw new NotFoundError('Seller profile not found');
    }

    assertSellerOwnership(actor, profile.userId);

    const updated = await this.db.updateSellerProfile(targetUserId, {
      ...(input.storeName !== undefined ? { storeName: input.storeName } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
    });

    return toSellerProfile(updated);
  }

  async listSellers(status?: SellerStatus): Promise<SellerProfile[]> {
    const profiles = await this.db.listSellerProfiles(status);
    return profiles.map(toSellerProfile);
  }

  async updateSellerStatus(
    sellerId: string,
    status: Extract<SellerStatus, 'APPROVED' | 'SUSPENDED'>,
    actorUserId = 'system',
  ): Promise<SellerProfile> {
    const profile = await this.db.findSellerById(sellerId);
    if (!profile) {
      throw new NotFoundError('Seller profile not found');
    }

    const updated = await this.db.transaction(async (tx) => {
      const next = await tx.updateSellerStatus(sellerId, status);
      await tx.createAuditLog({
        actorUserId,
        action: status === 'APPROVED' ? 'SELLER_APPROVED' : 'SELLER_SUSPENDED',
        entityType: 'SellerProfile',
        entityId: sellerId,
        metadata: { previousStatus: profile.status, nextStatus: status },
      });
      return next;
    });

    return toSellerProfile(updated);
  }
}
