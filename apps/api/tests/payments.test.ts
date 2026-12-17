import { PaymentIntentSchema, SellerPayoutSchema } from '@marketsphere/shared';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { signWebhookPayload } from '../src/lib/webhookSignature.js';
import { InMemoryMarketplaceDb } from './helpers/inMemoryDb.js';

async function setupOrderForPayment(db: InMemoryMarketplaceDb) {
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
    .send({ name: 'Wearables', slug: 'wearables' });
  const categoryId = catRes.body.category.id as string;

  const sellerReg = await request(app).post('/api/v1/auth/register').send({
    email: 'sellerpay@example.com',
    password: 'StrongPassword123!',
    fullName: 'Watch Studio',
    role: 'SELLER',
  });
  const sellerToken = sellerReg.body.tokens.accessToken as string;

  const onboard = await request(app)
    .post('/api/v1/sellers/onboard')
    .set('Authorization', `Bearer ${sellerToken}`)
    .send({ storeName: 'Watch Studio', slug: 'watch-studio' });
  const sellerId = onboard.body.seller.id as string;

  await request(app)
    .patch(`/api/v1/admin/sellers/${sellerId}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ status: 'APPROVED' });

  const prod = await request(app)
    .post('/api/v1/seller/products')
    .set('Authorization', `Bearer ${sellerToken}`)
    .send({
      title: 'Chrono Watch',
      slug: 'chrono-watch',
      categoryId,
      status: 'ACTIVE',
      variants: [{ sku: 'WATCH-01', title: 'Steel', priceCents: 10000, stock: 5 }],
    });
  const variantId = prod.body.product.variants[0].id as string;

  const buyerReg = await request(app).post('/api/v1/auth/register').send({
    email: 'buyerpay@example.com',
    password: 'StrongPassword123!',
    fullName: 'Buyer Pay',
    role: 'BUYER',
  });
  const buyerToken = buyerReg.body.tokens.accessToken as string;

  await request(app)
    .post('/api/v1/cart/items')
    .set('Authorization', `Bearer ${buyerToken}`)
    .send({ variantId, quantity: 2 });

  const checkout = await request(app)
    .post('/api/v1/orders/checkout')
    .set('Authorization', `Bearer ${buyerToken}`)
    .set('Idempotency-Key', 'idem-pay-order-001')
    .send({
      shippingAddress: {
        fullName: 'Buyer Pay',
        line1: '10 Main St',
        city: 'Denver',
        postalCode: '80202',
        country: 'US',
      },
    });
  const orderId = checkout.body.order.id as string;

  return { app, adminToken, sellerToken, buyerToken, orderId, variantId };
}

describe('Assessment 04: Sandbox Payments, HMAC Webhooks & Seller Payouts', () => {
  it('enforces order ownership on payment intents and verifies HMAC webhook signatures', async () => {
    const db = new InMemoryMarketplaceDb();
    const { app, buyerToken, orderId } = await setupOrderForPayment(db);

    const otherBuyer = await request(app).post('/api/v1/auth/register').send({
      email: 'otherbuyer@example.com',
      password: 'StrongPassword123!',
      fullName: 'Other Buyer',
      role: 'BUYER',
    });

    const forbiddenIntent = await request(app)
      .post('/api/v1/payments/intents')
      .set('Authorization', `Bearer ${otherBuyer.body.tokens.accessToken}`)
      .send({ orderId });
    expect(forbiddenIntent.status).toBe(403);

    const intentRes = await request(app)
      .post('/api/v1/payments/intents')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ orderId });
    expect(intentRes.status).toBe(201);
    const intent = PaymentIntentSchema.parse(intentRes.body.paymentIntent);
    expect(intent.amountCents).toBe(20000);
    expect(intent.status).toBe('REQUIRES_PAYMENT');

    // Unsigned or tampered webhook signature must return 401.
    const badWebhook = await request(app)
      .post('/api/v1/webhooks/payments')
      .set('X-MarketSphere-Signature', 'sha256=deadbeef')
      .send({
        eventId: 'evt_bad_01',
        type: 'payment.succeeded',
        data: { paymentIntentId: intent.id },
      });
    expect(badWebhook.status).toBe(401);
  });

  it('settles payment idempotently, commits reserved stock once, and credits 90% seller payouts', async () => {
    const db = new InMemoryMarketplaceDb();
    const { app, adminToken, sellerToken, buyerToken, orderId, variantId } =
      await setupOrderForPayment(db);

    const intentRes = await request(app)
      .post('/api/v1/payments/intents')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ orderId });
    const intentId = intentRes.body.paymentIntent.id as string;

    const webhookBody = JSON.stringify({
      eventId: 'evt_success_001',
      type: 'payment.succeeded',
      data: { paymentIntentId: intentId },
    });
    const signature = signWebhookPayload(webhookBody, env.WEBHOOK_SIGNING_SECRET);

    const firstDelivery = await request(app)
      .post('/api/v1/webhooks/payments')
      .set('Content-Type', 'application/json')
      .set('X-MarketSphere-Signature', signature)
      .send(webhookBody);

    expect(firstDelivery.status).toBe(200);
    expect(firstDelivery.body.replayed).toBe(false);
    expect(firstDelivery.body.paymentIntent.status).toBe('SUCCEEDED');

    // Duplicate webhook delivery with same eventId replays idempotently.
    const replayDelivery = await request(app)
      .post('/api/v1/webhooks/payments')
      .set('Content-Type', 'application/json')
      .set('X-MarketSphere-Signature', signature)
      .send(webhookBody);

    expect(replayDelivery.status).toBe(200);
    expect(replayDelivery.headers['x-idempotent-replay']).toBe('true');
    expect(replayDelivery.body.replayed).toBe(true);

    // Reserved stock (2) was committed from stock (5 -> 3, reservedStock -> 0) only once.
    const variant = await db.findVariantById(variantId);
    expect(variant?.stock).toBe(3);
    expect(variant?.reservedStock).toBe(0);

    // Seller sees exactly one payout (20000 gross, 2000 fee, 18000 net).
    const sellerPayoutsRes = await request(app)
      .get('/api/v1/seller/payouts')
      .set('Authorization', `Bearer ${sellerToken}`);
    expect(sellerPayoutsRes.status).toBe(200);
    expect(sellerPayoutsRes.body.payouts).toHaveLength(1);
    const payout = SellerPayoutSchema.parse(sellerPayoutsRes.body.payouts[0]);
    expect(payout.grossCents).toBe(20000);
    expect(payout.platformFeeCents).toBe(2000);
    expect(payout.netCents).toBe(18000);
    expect(payout.status).toBe('PENDING');

    // Seller cannot settle their own payout; Admin can settle it.
    const sellerSettle = await request(app)
      .patch(`/api/v1/admin/payouts/${payout.id}/settle`)
      .set('Authorization', `Bearer ${sellerToken}`);
    expect(sellerSettle.status).toBe(403);

    const adminSettle = await request(app)
      .patch(`/api/v1/admin/payouts/${payout.id}/settle`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminSettle.status).toBe(200);
    expect(adminSettle.body.payout.status).toBe('PAID');
  });

  it('releases reserved stock and cancels order on payment.failed webhook', async () => {
    const db = new InMemoryMarketplaceDb();
    const { app, buyerToken, orderId, variantId } = await setupOrderForPayment(db);

    const intentRes = await request(app)
      .post('/api/v1/payments/intents')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ orderId });
    const intentId = intentRes.body.paymentIntent.id as string;

    const failBody = JSON.stringify({
      eventId: 'evt_fail_001',
      type: 'payment.failed',
      data: { paymentIntentId: intentId, failureReason: 'Insufficient funds' },
    });
    const signature = signWebhookPayload(failBody, env.WEBHOOK_SIGNING_SECRET);

    const failRes = await request(app)
      .post('/api/v1/webhooks/payments')
      .set('Content-Type', 'application/json')
      .set('X-MarketSphere-Signature', signature)
      .send(failBody);

    expect(failRes.status).toBe(200);
    expect(failRes.body.paymentIntent.status).toBe('FAILED');

    const variant = await db.findVariantById(variantId);
    expect(variant?.stock).toBe(5);
    expect(variant?.reservedStock).toBe(0);

    const orderRes = await request(app)
      .get(`/api/v1/orders/${orderId}`)
      .set('Authorization', `Bearer ${buyerToken}`);
    expect(orderRes.body.order.status).toBe('CANCELLED');
  });
});
