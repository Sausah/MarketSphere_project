import { AdminAnalyticsSchema, AuditLogSchema, SellerAnalyticsSchema } from '@marketsphere/shared';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { signWebhookPayload } from '../src/lib/webhookSignature.js';
import { InMemoryMarketplaceDb } from './helpers/inMemoryDb.js';

describe('Assessment 08: Seller & Admin Analytics + Governance Audit Logs', () => {
  it('computes seller-scoped analytics, platform GMV/fees, and governance audit logs', async () => {
    const db = new InMemoryMarketplaceDb();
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
      .send({ name: 'Accessories', slug: 'accessories' });
    const categoryId = catRes.body.category.id as string;

    // Create Seller A (with low stock = 3) and Seller B (with zero orders).
    const sellerAReg = await request(app).post('/api/v1/auth/register').send({
      email: 'analyticsa@example.com',
      password: 'StrongPassword123!',
      fullName: 'Seller A',
      role: 'SELLER',
    });
    const sellerAToken = sellerAReg.body.tokens.accessToken as string;
    const sellerAOnboard = await request(app)
      .post('/api/v1/sellers/onboard')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .send({ storeName: 'Alpha Goods', slug: 'alpha-goods' });
    const sellerAId = sellerAOnboard.body.seller.id as string;

    await request(app)
      .patch(`/api/v1/admin/sellers/${sellerAId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'APPROVED' });

    const prodA = await request(app)
      .post('/api/v1/seller/products')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .send({
        title: 'Leather Sleeve',
        slug: 'leather-sleeve',
        categoryId,
        status: 'ACTIVE',
        variants: [{ sku: 'SLV-01', title: 'Tan', priceCents: 10000, stock: 3 }],
      });
    const variantAId = prodA.body.product.variants[0].id as string;

    const sellerBReg = await request(app).post('/api/v1/auth/register').send({
      email: 'analyticsb@example.com',
      password: 'StrongPassword123!',
      fullName: 'Seller B',
      role: 'SELLER',
    });
    const sellerBToken = sellerBReg.body.tokens.accessToken as string;
    await request(app)
      .post('/api/v1/sellers/onboard')
      .set('Authorization', `Bearer ${sellerBToken}`)
      .send({ storeName: 'Beta Goods', slug: 'beta-goods' });

    // Buyer checks out Seller A's item and settles payment via webhook.
    const buyerReg = await request(app).post('/api/v1/auth/register').send({
      email: 'analyticsbuyer@example.com',
      password: 'StrongPassword123!',
      fullName: 'Buyer',
      role: 'BUYER',
    });
    const buyerToken = buyerReg.body.tokens.accessToken as string;

    await request(app)
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ variantId: variantAId, quantity: 1 });

    const checkout = await request(app)
      .post('/api/v1/orders/checkout')
      .set('Authorization', `Bearer ${buyerToken}`)
      .set('Idempotency-Key', 'idem-analytics-001')
      .send({
        shippingAddress: {
          fullName: 'Buyer',
          line1: '101 Way',
          city: 'Boston',
          postalCode: '02110',
          country: 'US',
        },
      });
    const orderId = checkout.body.order.id as string;

    const intent = await request(app)
      .post('/api/v1/payments/intents')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ orderId });

    const webhookBody = JSON.stringify({
      eventId: 'evt_analytics_001',
      type: 'payment.succeeded',
      data: { paymentIntentId: intent.body.paymentIntent.id },
    });
    await request(app)
      .post('/api/v1/webhooks/payments')
      .set('Content-Type', 'application/json')
      .set('X-MarketSphere-Signature', signWebhookPayload(webhookBody, env.WEBHOOK_SIGNING_SECRET))
      .send(webhookBody);

    // Seller A sees their own metrics and low-stock alert (3 - 1 = 2 <= 5).
    const sellerAAnalyticsRes = await request(app)
      .get('/api/v1/seller/analytics')
      .set('Authorization', `Bearer ${sellerAToken}`);
    expect(sellerAAnalyticsRes.status).toBe(200);
    const sellerAStats = SellerAnalyticsSchema.parse(sellerAAnalyticsRes.body.analytics);
    expect(sellerAStats.grossRevenueCents).toBe(10000);
    expect(sellerAStats.netPayoutCents).toBe(9000);
    expect(sellerAStats.lowStockVariants).toHaveLength(1);
    expect(sellerAStats.lowStockVariants[0]?.availableStock).toBe(2);

    // Seller B sees strictly isolated zero revenue/orders (no data leakage).
    const sellerBAnalyticsRes = await request(app)
      .get('/api/v1/seller/analytics')
      .set('Authorization', `Bearer ${sellerBToken}`);
    expect(sellerBAnalyticsRes.status).toBe(200);
    const sellerBStats = SellerAnalyticsSchema.parse(sellerBAnalyticsRes.body.analytics);
    expect(sellerBStats.grossRevenueCents).toBe(0);
    expect(sellerBStats.totalVendorOrders).toBe(0);

    // Non-admin cannot access admin analytics or audit logs.
    const forbiddenAdminStats = await request(app)
      .get('/api/v1/admin/analytics')
      .set('Authorization', `Bearer ${sellerAToken}`);
    expect(forbiddenAdminStats.status).toBe(403);

    // Admin sees platform GMV, fee revenue, and SELLER_APPROVED audit log.
    const adminAnalyticsRes = await request(app)
      .get('/api/v1/admin/analytics')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminAnalyticsRes.status).toBe(200);
    const adminStats = AdminAnalyticsSchema.parse(adminAnalyticsRes.body.analytics);
    expect(adminStats.gmvCents).toBe(10000);
    expect(adminStats.platformFeeRevenueCents).toBe(1000);
    expect(adminStats.sellers.approved).toBe(1);
    expect(adminStats.sellers.pending).toBe(1);

    const auditLogsRes = await request(app)
      .get('/api/v1/admin/audit-logs')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(auditLogsRes.status).toBe(200);
    expect(auditLogsRes.body.auditLogs.length).toBeGreaterThanOrEqual(1);
    const firstLog = AuditLogSchema.parse(auditLogsRes.body.auditLogs[0]);
    expect(firstLog.action).toBe('SELLER_APPROVED');
  });
});
