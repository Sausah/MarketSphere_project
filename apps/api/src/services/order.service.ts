import crypto from 'node:crypto';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
  type CheckoutInput,
  type OrderDetail,
  type VendorOrder,
  type VendorOrderStatus,
} from '@marketsphere/shared';
import type { DbOrderRecord, DbVendorOrderRecord, MarketplaceDb } from '../lib/db.js';
import type { MarketplaceJobQueue } from '../lib/queue.js';
import { assertSellerOwnership } from '../middleware/auth.js';
import type { AuthenticatedUser } from '../types/express.js';

function toVendorOrder(record: DbVendorOrderRecord): VendorOrder {
  return {
    id: record.id,
    orderId: record.orderId,
    sellerId: record.sellerId,
    sellerStoreName: record.sellerStoreName,
    status: record.status,
    subtotalCents: record.subtotalCents,
    items: record.items.map((item) => ({
      id: item.id,
      variantId: item.variantId,
      sku: item.sku,
      productTitle: item.productTitle,
      variantTitle: item.variantTitle,
      unitPriceCents: item.unitPriceCents,
      quantity: item.quantity,
      lineTotalCents: item.lineTotalCents,
    })),
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

function toOrderDetail(record: DbOrderRecord): OrderDetail {
  return {
    id: record.id,
    buyerId: record.buyerId,
    status: record.status,
    totalCents: record.totalCents,
    shippingAddress: record.shippingAddress,
    vendorOrders: record.vendorOrders.map(toVendorOrder),
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

function computeCheckoutHash(input: CheckoutInput): string {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify({ shippingAddress: input.shippingAddress }))
    .digest('hex');
}

export class OrderService {
  constructor(
    private readonly db: MarketplaceDb,
    private readonly queue?: MarketplaceJobQueue,
  ) {}

  async checkout(
    userId: string,
    idempotencyKey: string | undefined,
    input: CheckoutInput,
  ): Promise<{ replayed: boolean; order: OrderDetail }> {
    const resolvedKey = (idempotencyKey ?? input.idempotencyKey)?.trim();
    if (!resolvedKey || resolvedKey.length < 8) {
      throw new ValidationError(
        'Checkout requires an Idempotency-Key header or idempotencyKey (min 8 characters)',
      );
    }

    const requestHash = computeCheckoutHash(input);

    const result = await this.db.transaction(async (tx) => {
      const existingRecord = await tx.findIdempotencyRecord(userId, 'checkout', resolvedKey);
      if (existingRecord) {
        if (existingRecord.requestHash !== requestHash) {
          throw new ConflictError(
            'Idempotency key has already been used with a different checkout payload',
          );
        }
        return {
          replayed: true,
          order: existingRecord.responseBody as OrderDetail,
        };
      }

      const cart = await tx.getOrCreateCart(userId);
      if (cart.items.length === 0) {
        throw new ValidationError('Cannot checkout with an empty cart');
      }

      const splitsBySeller = new Map<
        string,
        {
          sellerId: string;
          subtotalCents: number;
          items: Array<{
            variantId: string;
            sku: string;
            productTitle: string;
            variantTitle: string;
            unitPriceCents: number;
            quantity: number;
            lineTotalCents: number;
          }>;
        }
      >();

      let totalCents = 0;

      for (const item of cart.items) {
        if (item.context.productStatus !== 'ACTIVE' || item.context.sellerStatus !== 'APPROVED') {
          throw new ConflictError(`Item "${item.context.productTitle}" is no longer available`);
        }

        const reserved = await tx.reserveVariantStockAtomic(item.variantId, item.quantity);
        if (!reserved) {
          throw new ConflictError(
            `Insufficient available stock for SKU ${item.context.variant.sku}`,
          );
        }

        const unitPriceCents = item.context.variant.priceCents;
        const lineTotalCents = unitPriceCents * item.quantity;
        totalCents += lineTotalCents;

        const existingSplit = splitsBySeller.get(item.context.sellerId) ?? {
          sellerId: item.context.sellerId,
          subtotalCents: 0,
          items: [],
        };
        existingSplit.subtotalCents += lineTotalCents;
        existingSplit.items.push({
          variantId: item.variantId,
          sku: item.context.variant.sku,
          productTitle: item.context.productTitle,
          variantTitle: item.context.variant.title,
          unitPriceCents,
          quantity: item.quantity,
          lineTotalCents,
        });
        splitsBySeller.set(item.context.sellerId, existingSplit);
      }

      const createdOrder = await tx.createOrderWithSplits({
        buyerId: userId,
        totalCents,
        shippingAddress: input.shippingAddress,
        vendorSplits: Array.from(splitsBySeller.values()),
      });

      await tx.clearCart(cart.id);

      const orderDetail = toOrderDetail(createdOrder);
      await tx.saveIdempotencyRecord({
        userId,
        scope: 'checkout',
        key: resolvedKey,
        requestHash,
        statusCode: 201,
        responseBody: orderDetail,
      });

      return { replayed: false, order: orderDetail };
    });

    if (!result.replayed) {
      await this.queue?.enqueue('order.confirmed', {
        orderId: result.order.id,
        buyerId: result.order.buyerId,
        totalCents: result.order.totalCents,
      });
    }

    return result;
  }

  async listBuyerOrders(buyerId: string): Promise<OrderDetail[]> {
    const orders = await this.db.listBuyerOrders(buyerId);
    return orders.map(toOrderDetail);
  }

  async getOrderById(actor: AuthenticatedUser, orderId: string): Promise<OrderDetail> {
    const order = await this.db.findOrderById(orderId);
    if (!order) {
      throw new NotFoundError('Order not found');
    }
    if (actor.role !== 'ADMIN' && order.buyerId !== actor.id) {
      throw new ForbiddenError('You are not authorized to view this order');
    }
    return toOrderDetail(order);
  }

  async listSellerOrders(actorUserId: string): Promise<VendorOrder[]> {
    const seller = await this.db.findSellerByUserId(actorUserId);
    if (!seller) {
      throw new NotFoundError('Seller profile not found');
    }
    const vendorOrders = await this.db.listSellerVendorOrders(seller.id);
    return vendorOrders.map(toVendorOrder);
  }

  async updateVendorOrderStatus(
    actor: AuthenticatedUser,
    vendorOrderId: string,
    status: VendorOrderStatus,
  ): Promise<VendorOrder> {
    const vendorOrder = await this.db.findVendorOrderById(vendorOrderId);
    if (!vendorOrder) {
      throw new NotFoundError('Vendor order not found');
    }

    const seller = await this.db.findSellerById(vendorOrder.sellerId);
    if (!seller) {
      throw new NotFoundError('Seller profile not found');
    }

    assertSellerOwnership(actor, seller.userId);

    const updated = await this.db.updateVendorOrderStatus(vendorOrderId, status);
    await this.queue?.enqueue('vendor_order.status_updated', {
      vendorOrderId: updated.id,
      orderId: updated.orderId,
      status: updated.status,
    });
    return toVendorOrder(updated);
  }
}
