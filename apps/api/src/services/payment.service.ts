import crypto from 'node:crypto';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  type PaymentIntent,
  type PaymentWebhookEvent,
  type PayoutStatus,
  type SellerPayout,
} from '@marketsphere/shared';
import { env } from '../config/env.js';
import type { DbPaymentIntentRecord, DbSellerPayoutRecord, MarketplaceDb } from '../lib/db.js';
import { verifyWebhookSignature } from '../lib/webhookSignature.js';
import type { AuthenticatedUser } from '../types/express.js';

const PLATFORM_FEE_RATE = 0.1;

function toPaymentIntent(record: DbPaymentIntentRecord): PaymentIntent {
  return {
    id: record.id,
    orderId: record.orderId,
    buyerId: record.buyerId,
    amountCents: record.amountCents,
    currency: record.currency,
    provider: record.provider,
    providerRef: record.providerRef,
    status: record.status,
    failureReason: record.failureReason,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

function toSellerPayout(record: DbSellerPayoutRecord): SellerPayout {
  return {
    id: record.id,
    vendorOrderId: record.vendorOrderId,
    sellerId: record.sellerId,
    sellerStoreName: record.sellerStoreName,
    grossCents: record.grossCents,
    platformFeeCents: record.platformFeeCents,
    netCents: record.netCents,
    status: record.status,
    paidAt: record.paidAt ? record.paidAt.toISOString() : null,
    createdAt: record.createdAt.toISOString(),
  };
}

export class PaymentService {
  constructor(private readonly db: MarketplaceDb) {}

  async createPaymentIntent(
    actor: AuthenticatedUser,
    orderId: string,
  ): Promise<{ created: boolean; paymentIntent: PaymentIntent }> {
    const order = await this.db.findOrderById(orderId);
    if (!order) {
      throw new NotFoundError('Order not found');
    }
    if (actor.role !== 'ADMIN' && order.buyerId !== actor.id) {
      throw new ForbiddenError('You are not authorized to pay for this order');
    }
    if (order.status === 'CANCELLED') {
      throw new ConflictError('Cannot create payment intent for a cancelled order');
    }

    const existing = await this.db.findPaymentIntentByOrderId(orderId);
    if (existing) {
      return { created: false, paymentIntent: toPaymentIntent(existing) };
    }

    const created = await this.db.createPaymentIntent({
      orderId,
      buyerId: order.buyerId,
      amountCents: order.totalCents,
      provider: env.PAYMENT_PROVIDER,
      providerRef: `mock_pi_${crypto.randomUUID()}`,
    });

    return { created: true, paymentIntent: toPaymentIntent(created) };
  }

  async getPaymentIntentForOrder(
    actor: AuthenticatedUser,
    orderId: string,
  ): Promise<PaymentIntent> {
    const order = await this.db.findOrderById(orderId);
    if (!order) {
      throw new NotFoundError('Order not found');
    }
    if (actor.role !== 'ADMIN' && order.buyerId !== actor.id) {
      throw new ForbiddenError('You are not authorized to view this payment');
    }

    const intent = await this.db.findPaymentIntentByOrderId(orderId);
    if (!intent) {
      throw new NotFoundError('Payment intent not found for this order');
    }

    return toPaymentIntent(intent);
  }

  async handlePaymentWebhook(
    rawBody: string | Buffer,
    signatureHeader: string | undefined,
    event: PaymentWebhookEvent,
  ): Promise<{ replayed: boolean; paymentIntent: PaymentIntent }> {
    const isValid = verifyWebhookSignature(rawBody, signatureHeader, env.WEBHOOK_SIGNING_SECRET);
    if (!isValid) {
      throw new UnauthorizedError('Invalid webhook HMAC signature');
    }

    return this.db.transaction(async (tx) => {
      const existingWebhook = await tx.findWebhookEvent(env.PAYMENT_PROVIDER, event.eventId);
      const intent = await tx.findPaymentIntentById(event.data.paymentIntentId);

      if (existingWebhook) {
        if (!intent) {
          throw new NotFoundError('Payment intent not found');
        }
        return { replayed: true, paymentIntent: toPaymentIntent(intent) };
      }

      if (!intent) {
        throw new NotFoundError('Payment intent not found');
      }

      const order = await tx.findOrderById(intent.orderId);
      if (!order) {
        throw new NotFoundError('Order not found for payment intent');
      }

      let updatedIntent = intent;

      if (event.type === 'payment.succeeded') {
        if (intent.status !== 'SUCCEEDED') {
          updatedIntent = await tx.updatePaymentIntentStatus(intent.id, 'SUCCEEDED');

          for (const vo of order.vendorOrders) {
            for (const item of vo.items) {
              const committed = await tx.commitVariantStockAtomic(item.variantId, item.quantity);
              if (!committed) {
                throw new ConflictError(`Unable to commit reserved stock for SKU ${item.sku}`);
              }
            }

            const platformFeeCents = Math.round(vo.subtotalCents * PLATFORM_FEE_RATE);
            const netCents = vo.subtotalCents - platformFeeCents;
            await tx.createSellerPayout({
              vendorOrderId: vo.id,
              sellerId: vo.sellerId,
              grossCents: vo.subtotalCents,
              platformFeeCents,
              netCents,
            });
          }
        }
      } else if (event.type === 'payment.failed') {
        if (intent.status === 'REQUIRES_PAYMENT' || intent.status === 'PROCESSING') {
          updatedIntent = await tx.updatePaymentIntentStatus(
            intent.id,
            'FAILED',
            event.data.failureReason ?? 'Sandbox payment declined',
          );

          for (const vo of order.vendorOrders) {
            for (const item of vo.items) {
              await tx.releaseVariantStockAtomic(item.variantId, item.quantity);
            }
          }
          await tx.cancelOrderAndVendorOrders(order.id);
        }
      } else if (event.type === 'payment.refunded') {
        if (intent.status === 'REQUIRES_PAYMENT' || intent.status === 'PROCESSING') {
          for (const vo of order.vendorOrders) {
            for (const item of vo.items) {
              await tx.releaseVariantStockAtomic(item.variantId, item.quantity);
            }
          }
        }
        updatedIntent = await tx.updatePaymentIntentStatus(
          intent.id,
          'REFUNDED',
          event.data.failureReason ?? 'Refund processed',
        );
        await tx.cancelOrderAndVendorOrders(order.id);
      }

      await tx.createWebhookEvent({
        provider: env.PAYMENT_PROVIDER,
        eventId: event.eventId,
        eventType: event.type,
        payload: event,
      });

      return { replayed: false, paymentIntent: toPaymentIntent(updatedIntent) };
    });
  }

  async listSellerPayouts(actorUserId: string): Promise<SellerPayout[]> {
    const seller = await this.db.findSellerByUserId(actorUserId);
    if (!seller) {
      throw new NotFoundError('Seller profile not found');
    }
    const payouts = await this.db.listSellerPayouts(seller.id);
    return payouts.map(toSellerPayout);
  }

  async listAdminPayouts(status?: PayoutStatus): Promise<SellerPayout[]> {
    const payouts = await this.db.listAllPayouts(status);
    return payouts.map(toSellerPayout);
  }

  async settlePayout(payoutId: string, actorUserId = 'system'): Promise<SellerPayout> {
    const existing = await this.db.findSellerPayoutById(payoutId);
    if (!existing) {
      throw new NotFoundError('Seller payout not found');
    }
    if (existing.status === 'PAID') {
      return toSellerPayout(existing);
    }
    const settled = await this.db.transaction(async (tx) => {
      const paid = await tx.markSellerPayoutPaid(payoutId);
      await tx.createAuditLog({
        actorUserId,
        action: 'PAYOUT_SETTLED',
        entityType: 'SellerPayout',
        entityId: payoutId,
        metadata: { sellerId: existing.sellerId, netCents: existing.netCents },
      });
      return paid;
    });
    return toSellerPayout(settled);
  }
}
