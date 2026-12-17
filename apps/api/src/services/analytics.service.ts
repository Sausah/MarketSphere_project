import {
  NotFoundError,
  type AdminAnalytics,
  type AuditLogEntry,
  type SellerAnalytics,
} from '@marketsphere/shared';
import type { MarketplaceDb } from '../lib/db.js';

export class AnalyticsService {
  constructor(private readonly db: MarketplaceDb) {}

  async getSellerAnalytics(actorUserId: string): Promise<SellerAnalytics> {
    const seller = await this.db.findSellerByUserId(actorUserId);
    if (!seller) {
      throw new NotFoundError('Seller profile not found');
    }
    const analytics = await this.db.getSellerAnalytics(seller.id);
    if (!analytics) {
      throw new NotFoundError('Seller analytics unavailable');
    }
    return analytics;
  }

  async getAdminAnalytics(): Promise<AdminAnalytics> {
    return this.db.getAdminAnalytics();
  }

  async listAuditLogs(limit = 50): Promise<AuditLogEntry[]> {
    const logs = await this.db.listAuditLogs(limit);
    return logs.map((entry) => ({
      id: entry.id,
      actorUserId: entry.actorUserId,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      metadata: entry.metadata,
      createdAt: entry.createdAt.toISOString(),
    }));
  }
}
