import { DisputeSchema } from '@marketsphere/shared';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { InMemoryMarketplaceDb } from './helpers/inMemoryDb.js';

async function setupDisputeOrder(db: InMemoryMarketplaceDb) {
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
    .send({ name: 'Home', slug: 'home' });
  const categoryId = catRes.body.category.id as string;

  const sellerReg = await request(app).post('/api/v1/auth/register').send({
    email: 'disputeseller@example.com',
    password: 'StrongPassword123!',
    fullName: 'Home Store',
    role: 'SELLER',
  });
  const sellerToken = sellerReg.body.tokens.accessToken as string;

  const onboard = await request(app)
    .post('/api/v1/sellers/onboard')
    .set('Authorization', `Bearer ${sellerToken}`)
    .send({ storeName: 'Home Store', slug: 'home-store' });

  await request(app)
    .patch(`/api/v1/admin/sellers/${onboard.body.seller.id}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ status: 'APPROVED' });

  const prod = await request(app)
    .post('/api/v1/seller/products')
    .set('Authorization', `Bearer ${sellerToken}`)
    .send({
      title: 'Ceramic Mug',
      slug: 'ceramic-mug',
      categoryId,
      status: 'ACTIVE',
      variants: [{ sku: 'MUG-01', title: 'White', priceCents: 2400, stock: 10 }],
    });
  const variantId = prod.body.product.variants[0].id as string;

  const buyerReg = await request(app).post('/api/v1/auth/register').send({
    email: 'disputebuyer@example.com',
    password: 'StrongPassword123!',
    fullName: 'Buyer One',
    role: 'BUYER',
  });
  const buyerToken = buyerReg.body.tokens.accessToken as string;

  await request(app)
    .post('/api/v1/cart/items')
    .set('Authorization', `Bearer ${buyerToken}`)
    .send({ variantId, quantity: 1 });

  const checkout = await request(app)
    .post('/api/v1/orders/checkout')
    .set('Authorization', `Bearer ${buyerToken}`)
    .set('Idempotency-Key', 'idem-dispute-001')
    .send({
      shippingAddress: {
        fullName: 'Buyer One',
        line1: '12 Pine St',
        city: 'Chicago',
        postalCode: '60601',
        country: 'US',
      },
    });

  const orderId = checkout.body.order.id as string;
  const vendorOrderId = checkout.body.order.vendorOrders[0].id as string;

  return { app, adminToken, sellerToken, buyerToken, orderId, vendorOrderId };
}

describe('Assessment 10: Disputes, Refunds & Admin Resolution', () => {
  it('enforces buyer ownership, blocks duplicate disputes, and scopes dispute listings', async () => {
    const db = new InMemoryMarketplaceDb();
    const { app, sellerToken, buyerToken, vendorOrderId } = await setupDisputeOrder(db);

    const otherBuyer = await request(app).post('/api/v1/auth/register').send({
      email: 'stranger@example.com',
      password: 'StrongPassword123!',
      fullName: 'Stranger',
      role: 'BUYER',
    });

    const hijackRes = await request(app)
      .post('/api/v1/disputes')
      .set('Authorization', `Bearer ${otherBuyer.body.tokens.accessToken}`)
      .send({
        vendorOrderId,
        reason: 'DAMAGED_ITEM',
        description: 'Trying to dispute someone else order.',
      });
    expect(hijackRes.status).toBe(403);

    const openRes = await request(app)
      .post('/api/v1/disputes')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        vendorOrderId,
        reason: 'DAMAGED_ITEM',
        description: 'Mug handle arrived chipped inside the box.',
      });
    expect(openRes.status).toBe(201);
    const dispute = DisputeSchema.parse(openRes.body.dispute);
    expect(dispute.status).toBe('OPEN');
    expect(dispute.refundAmountCents).toBe(2400);

    // Duplicate dispute on the same vendor order returns 409.
    const dupRes = await request(app)
      .post('/api/v1/disputes')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        vendorOrderId,
        reason: 'OTHER',
        description: 'Opening a second dispute on the same order.',
      });
    expect(dupRes.status).toBe(409);

    // Seller sees their storefront's dispute; unrelated buyer sees 0.
    const sellerDisputes = await request(app)
      .get('/api/v1/disputes')
      .set('Authorization', `Bearer ${sellerToken}`);
    expect(sellerDisputes.body.disputes).toHaveLength(1);

    const strangerDisputes = await request(app)
      .get('/api/v1/disputes')
      .set('Authorization', `Bearer ${otherBuyer.body.tokens.accessToken}`);
    expect(strangerDisputes.body.disputes).toHaveLength(0);
  });

  it('requires ADMIN role to resolve disputes, cancels sub-order on refund, and writes audit log', async () => {
    const db = new InMemoryMarketplaceDb();
    const { app, adminToken, sellerToken, buyerToken, orderId, vendorOrderId } =
      await setupDisputeOrder(db);

    const openRes = await request(app)
      .post('/api/v1/disputes')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        vendorOrderId,
        reason: 'NOT_DELIVERED',
        description: 'Package never arrived after two weeks.',
      });
    const disputeId = openRes.body.dispute.id as string;

    // Seller cannot self-resolve dispute.
    const sellerResolve = await request(app)
      .post(`/api/v1/admin/disputes/${disputeId}/resolve`)
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({ decision: 'REJECTED', resolutionNote: 'Seller tried to reject' });
    expect(sellerResolve.status).toBe(403);

    // Admin approves refund.
    const resolveRes = await request(app)
      .post(`/api/v1/admin/disputes/${disputeId}/resolve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVED_REFUND', resolutionNote: 'Carrier confirmed lost parcel.' });
    expect(resolveRes.status).toBe(200);
    expect(resolveRes.body.dispute.status).toBe('APPROVED_REFUND');

    // Parent order / vendor sub-order transitioned to CANCELLED.
    const orderRes = await request(app)
      .get(`/api/v1/orders/${orderId}`)
      .set('Authorization', `Bearer ${buyerToken}`);
    expect(orderRes.body.order.status).toBe('CANCELLED');

    // Double resolution blocked with 409 Conflict.
    const doubleResolve = await request(app)
      .post(`/api/v1/admin/disputes/${disputeId}/resolve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'REJECTED', resolutionNote: 'Second try' });
    expect(doubleResolve.status).toBe(409);

    // Audit log captured DISPUTE_RESOLVED.
    const logsRes = await request(app)
      .get('/api/v1/admin/audit-logs')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(
      logsRes.body.auditLogs.some((l: { action: string }) => l.action === 'DISPUTE_RESOLVED'),
    ).toBe(true);
  });
});
