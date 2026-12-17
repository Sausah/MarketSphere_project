import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  type Dispute,
  type OpenDisputeInput,
} from '@marketsphere/shared';
import type { DbDisputeRecord, MarketplaceDb } from '../lib/db.js';
import type { AuthenticatedUser } from '../types/express.js';

function toDispute(record: DbDisputeRecord): Dispute {
  return {
    id: record.id,
    vendorOrderId: record.vendorOrderId,
    orderId: record.orderId,
    buyerId: record.buyerId,
    sellerId: record.sellerId,
    reason: record.reason,
    description: record.description,
    status: record.status,
    refundAmountCents: record.refundAmountCents,
    resolutionNote: record.resolutionNote,
    resolvedByUserId: record.resolvedByUserId,
    resolvedAt: record.resolvedAt ? record.resolvedAt.toISOString() : null,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

export class DisputeService {
  constructor(private readonly db: MarketplaceDb) {}

  async openDispute(buyerId: string, input: OpenDisputeInput): Promise<Dispute> {
    return this.db.transaction(async (tx) => {
      const vendorOrder = await tx.findVendorOrderById(input.vendorOrderId);
      if (!vendorOrder) {
        throw new NotFoundError('Vendor order not found');
      }

      const order = await tx.findOrderById(vendorOrder.orderId);
      if (!order) {
        throw new NotFoundError('Parent order not found');
      }

      if (order.buyerId !== buyerId) {
        throw new ForbiddenError('You can only open a dispute for your own order');
      }

      if (vendorOrder.status === 'CANCELLED') {
        throw new ConflictError('Cannot open a dispute on a cancelled vendor order');
      }

      const existing = await tx.findDisputeByVendorOrderId(vendorOrder.id);
      if (existing) {
        throw new ConflictError('A dispute already exists for this vendor order');
      }

      const created = await tx.createDispute({
        vendorOrderId: vendorOrder.id,
        orderId: order.id,
        buyerId,
        sellerId: vendorOrder.sellerId,
        reason: input.reason,
        description: input.description,
        refundAmountCents: vendorOrder.subtotalCents,
      });

      return toDispute(created);
    });
  }

  async listDisputes(actor: AuthenticatedUser): Promise<Dispute[]> {
    if (actor.role === 'ADMIN') {
      const all = await this.db.listDisputes();
      return all.map(toDispute);
    }

    if (actor.role === 'SELLER') {
      const seller = await this.db.findSellerByUserId(actor.id);
      if (!seller) {
        return [];
      }
      const sellerDisputes = await this.db.listDisputes({ sellerId: seller.id });
      return sellerDisputes.map(toDispute);
    }

    const buyerDisputes = await this.db.listDisputes({ buyerId: actor.id });
    return buyerDisputes.map(toDispute);
  }

  async resolveDispute(
    adminUserId: string,
    disputeId: string,
    decision: 'APPROVED_REFUND' | 'REJECTED',
    resolutionNote: string,
  ): Promise<Dispute> {
    return this.db.transaction(async (tx) => {
      const existing = await tx.findDisputeById(disputeId);
      if (!existing) {
        throw new NotFoundError('Dispute not found');
      }

      if (existing.status !== 'OPEN' && existing.status !== 'UNDER_REVIEW') {
        throw new ConflictError(`Dispute has already been resolved (${existing.status})`);
      }

      const resolved = await tx.resolveDispute(disputeId, {
        status: decision,
        resolvedByUserId: adminUserId,
        resolutionNote,
      });

      if (decision === 'APPROVED_REFUND') {
        await tx.updateVendorOrderStatus(existing.vendorOrderId, 'CANCELLED');
      }

      await tx.createAuditLog({
        actorUserId: adminUserId,
        action: 'DISPUTE_RESOLVED',
        entityType: 'Dispute',
        entityId: disputeId,
        metadata: {
          decision,
          vendorOrderId: existing.vendorOrderId,
          refundAmountCents: decision === 'APPROVED_REFUND' ? existing.refundAmountCents : 0,
        },
      });

      return toDispute(resolved);
    });
  }
}
