import {
  ConflictError,
  NotFoundError,
  type AddCartItemInput,
  type Cart,
  type CartItem,
} from '@marketsphere/shared';
import type { DbCartRecord, MarketplaceDb } from '../lib/db.js';

function toCart(record: DbCartRecord): Cart {
  const items: CartItem[] = record.items.map((item) => {
    const unitPriceCents = item.context.variant.priceCents;
    const availableStock = Math.max(
      0,
      item.context.variant.stock - item.context.variant.reservedStock,
    );
    return {
      id: item.id,
      variantId: item.variantId,
      productId: item.context.productId,
      productTitle: item.context.productTitle,
      productSlug: item.context.productSlug,
      variantTitle: item.context.variant.title,
      sku: item.context.variant.sku,
      sellerId: item.context.sellerId,
      sellerStoreName: item.context.sellerStoreName,
      unitPriceCents,
      quantity: item.quantity,
      lineTotalCents: unitPriceCents * item.quantity,
      availableStock,
    };
  });

  return {
    id: record.id,
    userId: record.userId,
    items,
    subtotalCents: items.reduce((sum, i) => sum + i.lineTotalCents, 0),
    totalItems: items.reduce((sum, i) => sum + i.quantity, 0),
  };
}

export class CartService {
  constructor(private readonly db: MarketplaceDb) {}

  async getCart(userId: string): Promise<Cart> {
    const cart = await this.db.getOrCreateCart(userId);
    return toCart(cart);
  }

  async addItem(userId: string, input: AddCartItemInput): Promise<Cart> {
    const context = await this.db.findVariantContext(input.variantId);
    if (!context || context.productStatus !== 'ACTIVE' || context.sellerStatus !== 'APPROVED') {
      throw new NotFoundError('Product variant is not available');
    }

    const cart = await this.db.getOrCreateCart(userId);
    const existingItem = cart.items.find((i) => i.variantId === input.variantId);
    const desiredQty = (existingItem?.quantity ?? 0) + input.quantity;
    const availableStock = Math.max(0, context.variant.stock - context.variant.reservedStock);

    if (desiredQty > availableStock) {
      throw new ConflictError(
        `Insufficient stock for SKU ${context.variant.sku} (available: ${availableStock})`,
      );
    }

    await this.db.upsertCartItem(cart.id, input.variantId, desiredQty);
    const updated = await this.db.getOrCreateCart(userId);
    return toCart(updated);
  }

  async updateItem(userId: string, itemId: string, quantity: number): Promise<Cart> {
    const cart = await this.db.getOrCreateCart(userId);
    const existingItem = cart.items.find((i) => i.id === itemId);
    if (!existingItem) {
      throw new NotFoundError('Cart item not found');
    }

    const availableStock = Math.max(
      0,
      existingItem.context.variant.stock - existingItem.context.variant.reservedStock,
    );
    if (quantity > availableStock) {
      throw new ConflictError(
        `Insufficient stock for SKU ${existingItem.context.variant.sku} (available: ${availableStock})`,
      );
    }

    await this.db.updateCartItemQuantity(cart.id, itemId, quantity);
    const updated = await this.db.getOrCreateCart(userId);
    return toCart(updated);
  }

  async removeItem(userId: string, itemId: string): Promise<Cart> {
    const cart = await this.db.getOrCreateCart(userId);
    const removed = await this.db.removeCartItem(cart.id, itemId);
    if (!removed) {
      throw new NotFoundError('Cart item not found');
    }

    const updated = await this.db.getOrCreateCart(userId);
    return toCart(updated);
  }
}
