import { ProductReviewsResponseSchema } from '@marketsphere/shared';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { InMemoryJobQueue } from '../src/lib/queue.js';
import { processMarketplaceJob } from '../src/workers/marketplace.worker.js';
import { InMemoryMarketplaceDb } from './helpers/inMemoryDb.js';

async function setupPurchasedProductScenario(db: InMemoryMarketplaceDb, queue: InMemoryJobQueue) {
  await db.seedAdmin('admin@marketsphere.local', 'AdminPassword123!');
  const app = createApp({ db, queue });

  const adminLogin = await request(app).post('/api/v1/auth/login').send({
    email: 'admin@marketsphere.local',
    password: 'AdminPassword123!',
  });
  const adminToken = adminLogin.body.tokens.accessToken as string;

  const catRes = await request(app)
    .post('/api/v1/admin/categories')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ name: 'Lighting', slug: 'lighting' });
  const categoryId = catRes.body.category.id as string;

  const sellerReg = await request(app).post('/api/v1/auth/register').send({
    email: 'lampseller@example.com',
    password: 'StrongPassword123!',
    fullName: 'Lamp Maker',
    role: 'SELLER',
  });
  const sellerToken = sellerReg.body.tokens.accessToken as string;

  const onboard = await request(app)
    .post('/api/v1/sellers/onboard')
    .set('Authorization', `Bearer ${sellerToken}`)
    .send({ storeName: 'Lamp Studio', slug: 'lamp-studio' });

  await request(app)
    .patch(`/api/v1/admin/sellers/${onboard.body.seller.id}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ status: 'APPROVED' });

  const prod = await request(app)
    .post('/api/v1/seller/products')
    .set('Authorization', `Bearer ${sellerToken}`)
    .send({
      title: 'Desk Lamp',
      slug: 'desk-lamp',
      categoryId,
      status: 'ACTIVE',
      variants: [{ sku: 'LAMP-01', title: 'Warm Brass', priceCents: 6500, stock: 10 }],
    });
  const productId = prod.body.product.id as string;
  const variantId = prod.body.product.variants[0].id as string;

  const buyer1Reg = await request(app).post('/api/v1/auth/register').send({
    email: 'verifiedbuyer@example.com',
    password: 'StrongPassword123!',
    fullName: 'Verified Buyer',
    role: 'BUYER',
  });
  const buyer1Token = buyer1Reg.body.tokens.accessToken as string;

  await request(app)
    .post('/api/v1/cart/items')
    .set('Authorization', `Bearer ${buyer1Token}`)
    .send({ variantId, quantity: 1 });

  await request(app)
    .post('/api/v1/orders/checkout')
    .set('Authorization', `Bearer ${buyer1Token}`)
    .set('Idempotency-Key', 'idem-review-checkout-001')
    .send({
      shippingAddress: {
        fullName: 'Verified Buyer',
        line1: '55 Oak Ave',
        city: 'Portland',
        postalCode: '97201',
        country: 'US',
      },
    });

  const buyer2Reg = await request(app).post('/api/v1/auth/register').send({
    email: 'unverified@example.com',
    password: 'StrongPassword123!',
    fullName: 'Window Shopper',
    role: 'BUYER',
  });
  const buyer2Token = buyer2Reg.body.tokens.accessToken as string;

  return { app, adminToken, productId, buyer1Token, buyer2Token };
}

describe('Assessment 05: Verified Reviews, Moderation & BullMQ Jobs', () => {
  it('allows only verified purchasers to submit one review and enqueues async jobs', async () => {
    const db = new InMemoryMarketplaceDb();
    const queue = new InMemoryJobQueue();
    const { app, productId, buyer1Token, buyer2Token } = await setupPurchasedProductScenario(
      db,
      queue,
    );

    // Checkout enqueued order.confirmed job.
    expect(queue.jobs.some((j) => j.name === 'order.confirmed')).toBe(true);

    // Unverified buyer cannot submit a review.
    const unverifiedRes = await request(app)
      .post(`/api/v1/products/${productId}/reviews`)
      .set('Authorization', `Bearer ${buyer2Token}`)
      .send({
        rating: 5,
        title: 'Never bought it',
        comment: 'Trying to post a fake review.',
      });
    expect(unverifiedRes.status).toBe(403);

    // Verified buyer submits review -> 201 and review.submitted job enqueued.
    const createRes = await request(app)
      .post(`/api/v1/products/${productId}/reviews`)
      .set('Authorization', `Bearer ${buyer1Token}`)
      .send({
        rating: 5,
        title: 'Solid brass finish',
        comment: 'Great warm lighting for late-night reading.',
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.review.verifiedPurchase).toBe(true);

    const reviewJob = queue.jobs.find((j) => j.name === 'review.submitted');
    expect(reviewJob).toBeDefined();
    const processed = await processMarketplaceJob(reviewJob!.name, reviewJob!.payload);
    expect(processed.handled).toBe(true);

    // Duplicate review by same buyer returns 409 Conflict.
    const dupRes = await request(app)
      .post(`/api/v1/products/${productId}/reviews`)
      .set('Authorization', `Bearer ${buyer1Token}`)
      .send({
        rating: 4,
        title: 'Second review attempt',
        comment: 'Should be rejected as duplicate.',
      });
    expect(dupRes.status).toBe(409);
  });

  it('enforces review ownership, computes rating summaries, and supports admin moderation', async () => {
    const db = new InMemoryMarketplaceDb();
    const queue = new InMemoryJobQueue();
    const { app, adminToken, productId, buyer1Token, buyer2Token } =
      await setupPurchasedProductScenario(db, queue);

    const created = await request(app)
      .post(`/api/v1/products/${productId}/reviews`)
      .set('Authorization', `Bearer ${buyer1Token}`)
      .send({
        rating: 4,
        title: 'Very good',
        comment: 'Sturdy base and clean dimming switch.',
      });
    const reviewId = created.body.review.id as string;

    // Other buyer cannot edit or delete someone else's review.
    const hijackEdit = await request(app)
      .patch(`/api/v1/reviews/${reviewId}`)
      .set('Authorization', `Bearer ${buyer2Token}`)
      .send({ rating: 1 });
    expect(hijackEdit.status).toBe(403);

    const hijackDelete = await request(app)
      .delete(`/api/v1/reviews/${reviewId}`)
      .set('Authorization', `Bearer ${buyer2Token}`);
    expect(hijackDelete.status).toBe(403);

    // Public summary includes published review.
    const publicBefore = await request(app).get('/api/v1/catalog/desk-lamp/reviews');
    expect(publicBefore.status).toBe(200);
    const parsedBefore = ProductReviewsResponseSchema.parse(publicBefore.body);
    expect(parsedBefore.summary.averageRating).toBe(4);
    expect(parsedBefore.summary.totalReviews).toBe(1);
    expect(parsedBefore.summary.breakdown['4']).toBe(1);

    // Admin hides review -> public listing and summary exclude it.
    const hideRes = await request(app)
      .patch(`/api/v1/admin/reviews/${reviewId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'HIDDEN' });
    expect(hideRes.status).toBe(200);

    const publicAfter = await request(app).get('/api/v1/catalog/desk-lamp/reviews');
    const parsedAfter = ProductReviewsResponseSchema.parse(publicAfter.body);
    expect(parsedAfter.summary.totalReviews).toBe(0);
    expect(parsedAfter.summary.averageRating).toBe(0);
  });
});
