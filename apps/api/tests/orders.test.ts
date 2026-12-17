import { OrderDetailSchema } from '@marketsphere/shared';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { InMemoryMarketplaceDb } from './helpers/inMemoryDb.js';

async function setupMultiVendorCatalog(db: InMemoryMarketplaceDb) {
  await db.seedAdmin('admin@marketsphere.local', 'AdminPassword123!');
  const app = createApp({ db });

  const adminLogin = await request(app).post('/api/v1/auth/login').send({
    email: 'admin@marketsphere.local',
    password: 'AdminPassword123!',
  });
  const adminToken = adminLogin.body.tokens.accessToken as string;

  const catRes = await request(app)
    .post('/api/v1/admin/categories')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ name: 'Peripherals', slug: 'peripherals' });
  const categoryId = catRes.body.category.id as string;

  async function createApprovedSellerWithProduct(params: {
    email: string;
    storeName: string;
    slug: string;
    productTitle: string;
    productSlug: string;
    sku: string;
    priceCents: number;
    stock: number;
  }) {
    const reg = await request(app).post('/api/v1/auth/register').send({
      email: params.email,
      password: 'StrongPassword123!',
      fullName: params.storeName,
      role: 'SELLER',
    });
    const token = reg.body.tokens.accessToken as string;

    const onboard = await request(app)
      .post('/api/v1/sellers/onboard')
      .set('Authorization', `Bearer ${token}`)
      .send({ storeName: params.storeName, slug: params.slug });
    const sellerId = onboard.body.seller.id as string;

    await request(app)
      .patch(`/api/v1/admin/sellers/${sellerId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'APPROVED' });

    const prod = await request(app)
      .post('/api/v1/seller/products')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: params.productTitle,
        slug: params.productSlug,
        categoryId,
        status: 'ACTIVE',
        variants: [
          {
            sku: params.sku,
            title: 'Default',
            priceCents: params.priceCents,
            stock: params.stock,
          },
        ],
      });

    return {
      token,
      sellerId,
      productId: prod.body.product.id as string,
      variantId: prod.body.product.variants[0].id as string,
    };
  }

  const vendorA = await createApprovedSellerWithProduct({
    email: 'vendora@example.com',
    storeName: 'Vendor Alpha',
    slug: 'vendor-alpha',
    productTitle: 'Mechanical Mouse',
    productSlug: 'mechanical-mouse',
    sku: 'MOUSE-01',
    priceCents: 5000,
    stock: 4,
  });

  const vendorB = await createApprovedSellerWithProduct({
    email: 'vendorb@example.com',
    storeName: 'Vendor Beta',
    slug: 'vendor-beta',
    productTitle: 'Desk Mat',
    productSlug: 'desk-mat',
    sku: 'MAT-01',
    priceCents: 2500,
    stock: 2,
  });

  const buyerReg = await request(app).post('/api/v1/auth/register').send({
    email: 'buyer@example.com',
    password: 'StrongPassword123!',
    fullName: 'Buyer One',
    role: 'BUYER',
  });
  const buyerToken = buyerReg.body.tokens.accessToken as string;

  return { app, vendorA, vendorB, buyerToken };
}

describe('Assessment 03: Cart, Multi-Vendor Checkout, Idempotency & Fulfillment', () => {
  const shippingAddress = {
    fullName: 'Buyer One',
    line1: '42 Market Street',
    city: 'Austin',
    postalCode: '78701',
    country: 'US',
  };

  it('splits multi-vendor cart into vendor orders and replays idempotent checkout', async () => {
    const db = new InMemoryMarketplaceDb();
    const { app, vendorA, vendorB, buyerToken } = await setupMultiVendorCatalog(db);

    await request(app)
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ variantId: vendorA.variantId, quantity: 2 });

    await request(app)
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ variantId: vendorB.variantId, quantity: 1 });

    const idempotencyKey = 'idem-checkout-001';

    const firstCheckout = await request(app)
      .post('/api/v1/orders/checkout')
      .set('Authorization', `Bearer ${buyerToken}`)
      .set('Idempotency-Key', idempotencyKey)
      .send({ shippingAddress });

    expect(firstCheckout.status).toBe(201);
    const order = OrderDetailSchema.parse(firstCheckout.body.order);
    expect(order.totalCents).toBe(2 * 5000 + 2500);
    expect(order.vendorOrders).toHaveLength(2);

    // Replaying the exact same Idempotency-Key returns 200 and does NOT double-reserve stock.
    const replayCheckout = await request(app)
      .post('/api/v1/orders/checkout')
      .set('Authorization', `Bearer ${buyerToken}`)
      .set('Idempotency-Key', idempotencyKey)
      .send({ shippingAddress });

    expect(replayCheckout.status).toBe(200);
    expect(replayCheckout.headers['x-idempotent-replay']).toBe('true');
    expect(replayCheckout.body.order.id).toBe(order.id);

    // Reusing the same key with a different address returns 409 Conflict.
    const mismatchedReuse = await request(app)
      .post('/api/v1/orders/checkout')
      .set('Authorization', `Bearer ${buyerToken}`)
      .set('Idempotency-Key', idempotencyKey)
      .send({
        shippingAddress: { ...shippingAddress, city: 'Seattle' },
      });
    expect(mismatchedReuse.status).toBe(409);

    // Verify stock was reserved only once (Vendor A: 4 - 2 = 2 remaining).
    const variantA = await db.findVariantById(vendorA.variantId);
    expect(variantA?.reservedStock).toBe(2);

    // Cart was cleared after checkout.
    const cartAfter = await request(app)
      .get('/api/v1/cart')
      .set('Authorization', `Bearer ${buyerToken}`);
    expect(cartAfter.body.cart.items).toHaveLength(0);
  });

  it('rolls back earlier stock reservations if a later cart item lacks stock at checkout', async () => {
    const db = new InMemoryMarketplaceDb();
    const { app, vendorA, vendorB, buyerToken } = await setupMultiVendorCatalog(db);

    await request(app)
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ variantId: vendorA.variantId, quantity: 2 });

    await request(app)
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ variantId: vendorB.variantId, quantity: 2 });

    // Vendor B lowers stock from 2 -> 1 before buyer checks out.
    await request(app)
      .patch(`/api/v1/seller/products/${vendorB.productId}/variants/${vendorB.variantId}/stock`)
      .set('Authorization', `Bearer ${vendorB.token}`)
      .send({ delta: -1 });

    const failedCheckout = await request(app)
      .post('/api/v1/orders/checkout')
      .set('Authorization', `Bearer ${buyerToken}`)
      .set('Idempotency-Key', 'idem-rollback-001')
      .send({ shippingAddress });

    expect(failedCheckout.status).toBe(409);

    // Vendor A's stock reservation must be rolled back completely (reservedStock = 0).
    const variantA = await db.findVariantById(vendorA.variantId);
    expect(variantA?.reservedStock).toBe(0);
  });

  it('isolates vendor sub-orders per seller and updates parent order status on fulfillment', async () => {
    const db = new InMemoryMarketplaceDb();
    const { app, vendorA, vendorB, buyerToken } = await setupMultiVendorCatalog(db);

    await request(app)
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ variantId: vendorA.variantId, quantity: 1 });
    await request(app)
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ variantId: vendorB.variantId, quantity: 1 });

    const checkoutRes = await request(app)
      .post('/api/v1/orders/checkout')
      .set('Authorization', `Bearer ${buyerToken}`)
      .set('Idempotency-Key', 'idem-fulfill-001')
      .send({ shippingAddress });
    const orderId = checkoutRes.body.order.id as string;

    const sellerAOrders = await request(app)
      .get('/api/v1/seller/orders')
      .set('Authorization', `Bearer ${vendorA.token}`);
    expect(sellerAOrders.status).toBe(200);
    expect(sellerAOrders.body.vendorOrders).toHaveLength(1);
    const voAId = sellerAOrders.body.vendorOrders[0].id as string;

    // Vendor B cannot update Vendor A's sub-order.
    const hijackRes = await request(app)
      .patch(`/api/v1/seller/orders/${voAId}/status`)
      .set('Authorization', `Bearer ${vendorB.token}`)
      .send({ status: 'SHIPPED' });
    expect(hijackRes.status).toBe(403);

    // Vendor A marks sub-order DELIVERED -> parent order becomes PARTIALLY_FULFILLED.
    const deliverA = await request(app)
      .patch(`/api/v1/seller/orders/${voAId}/status`)
      .set('Authorization', `Bearer ${vendorA.token}`)
      .send({ status: 'DELIVERED' });
    expect(deliverA.status).toBe(200);

    const buyerOrderMid = await request(app)
      .get(`/api/v1/orders/${orderId}`)
      .set('Authorization', `Bearer ${buyerToken}`);
    expect(buyerOrderMid.body.order.status).toBe('PARTIALLY_FULFILLED');

    // Vendor B also marks DELIVERED -> parent order becomes FULFILLED.
    const sellerBOrders = await request(app)
      .get('/api/v1/seller/orders')
      .set('Authorization', `Bearer ${vendorB.token}`);
    const voBId = sellerBOrders.body.vendorOrders[0].id as string;

    await request(app)
      .patch(`/api/v1/seller/orders/${voBId}/status`)
      .set('Authorization', `Bearer ${vendorB.token}`)
      .send({ status: 'DELIVERED' });

    const buyerOrderDone = await request(app)
      .get(`/api/v1/orders/${orderId}`)
      .set('Authorization', `Bearer ${buyerToken}`);
    expect(buyerOrderDone.body.order.status).toBe('FULFILLED');
  });
});
