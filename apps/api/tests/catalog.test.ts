import { ConflictError } from '@marketsphere/shared';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { CatalogService } from '../src/services/catalog.service.js';
import { InMemoryMarketplaceDb } from './helpers/inMemoryDb.js';

async function setupMarketplaceActors(db: InMemoryMarketplaceDb) {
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
    .send({ name: 'Electronics', slug: 'electronics', description: 'Gadgets and audio' });
  const categoryId = catRes.body.category.id as string;

  const sellerAReg = await request(app).post('/api/v1/auth/register').send({
    email: 'sellera@example.com',
    password: 'StrongPassword123!',
    fullName: 'Seller A',
    role: 'SELLER',
  });
  const sellerAToken = sellerAReg.body.tokens.accessToken as string;

  const sellerAOnboard = await request(app)
    .post('/api/v1/sellers/onboard')
    .set('Authorization', `Bearer ${sellerAToken}`)
    .send({ storeName: 'Alpha Tech', slug: 'alpha-tech' });
  const sellerAId = sellerAOnboard.body.seller.id as string;

  return { app, adminToken, categoryId, sellerAToken, sellerAId };
}

describe('Assessment 02: Catalog, Variants, Ownership & Concurrency-Safe Inventory', () => {
  it('enforces ADMIN-only category creation and requires APPROVED seller status to create products', async () => {
    const db = new InMemoryMarketplaceDb();
    const { app, adminToken, categoryId, sellerAToken, sellerAId } =
      await setupMarketplaceActors(db);

    // Non-admin seller cannot create categories.
    const forbiddenCat = await request(app)
      .post('/api/v1/admin/categories')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .send({ name: 'Fashion', slug: 'fashion' });
    expect(forbiddenCat.status).toBe(403);

    // Pending seller cannot publish products yet.
    const pendingCreate = await request(app)
      .post('/api/v1/seller/products')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .send({
        title: 'Wireless DAC',
        slug: 'wireless-dac',
        categoryId,
        status: 'ACTIVE',
        variants: [{ sku: 'DAC-01', title: 'Black', priceCents: 19900, stock: 5 }],
      });
    expect(pendingCreate.status).toBe(403);

    // Admin approves Seller A, who can then create products.
    await request(app)
      .patch(`/api/v1/admin/sellers/${sellerAId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'APPROVED' });

    const createdRes = await request(app)
      .post('/api/v1/seller/products')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .send({
        title: 'Wireless DAC',
        slug: 'wireless-dac',
        categoryId,
        status: 'ACTIVE',
        variants: [{ sku: 'dac-01', title: 'Black', priceCents: 19900, stock: 5 }],
      });

    expect(createdRes.status).toBe(201);
    expect(createdRes.body.product.variants[0].sku).toBe('DAC-01');
  });

  it('filters public catalog to ACTIVE products from APPROVED sellers and enforces ownership', async () => {
    const db = new InMemoryMarketplaceDb();
    const { app, adminToken, categoryId, sellerAToken, sellerAId } =
      await setupMarketplaceActors(db);

    await request(app)
      .patch(`/api/v1/admin/sellers/${sellerAId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'APPROVED' });

    const activeRes = await request(app)
      .post('/api/v1/seller/products')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .send({
        title: 'Studio Microphone',
        slug: 'studio-microphone',
        categoryId,
        status: 'ACTIVE',
        variants: [{ sku: 'MIC-01', title: 'USB-C', priceCents: 12900, stock: 8 }],
      });
    const productId = activeRes.body.product.id as string;
    const variantId = activeRes.body.product.variants[0].id as string;

    // Draft product is excluded from public catalog.
    await request(app)
      .post('/api/v1/seller/products')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .send({
        title: 'Secret Prototype',
        slug: 'secret-prototype',
        categoryId,
        status: 'DRAFT',
        variants: [{ sku: 'PROTO-01', title: 'V1', priceCents: 9900, stock: 2 }],
      });

    const publicList = await request(app).get('/api/v1/catalog?search=studio');
    expect(publicList.status).toBe(200);
    expect(publicList.body.total).toBe(1);
    expect(publicList.body.items[0].slug).toBe('studio-microphone');

    const draftDetail = await request(app).get('/api/v1/catalog/secret-prototype');
    expect(draftDetail.status).toBe(404);

    // Seller B cannot mutate Seller A's product or stock.
    const sellerBReg = await request(app).post('/api/v1/auth/register').send({
      email: 'sellerb@example.com',
      password: 'StrongPassword123!',
      fullName: 'Seller B',
      role: 'SELLER',
    });
    const sellerBToken = sellerBReg.body.tokens.accessToken as string;

    const hijackProduct = await request(app)
      .patch(`/api/v1/seller/products/${productId}`)
      .set('Authorization', `Bearer ${sellerBToken}`)
      .send({ title: 'Hijacked' });
    expect(hijackProduct.status).toBe(403);

    const hijackStock = await request(app)
      .patch(`/api/v1/seller/products/${productId}/variants/${variantId}/stock`)
      .set('Authorization', `Bearer ${sellerBToken}`)
      .send({ delta: -5 });
    expect(hijackStock.status).toBe(403);
  });

  it('prevents negative stock adjustments and concurrent overselling reservations', async () => {
    const db = new InMemoryMarketplaceDb();
    const { app, adminToken, categoryId, sellerAToken, sellerAId } =
      await setupMarketplaceActors(db);

    await request(app)
      .patch(`/api/v1/admin/sellers/${sellerAId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'APPROVED' });

    const created = await request(app)
      .post('/api/v1/seller/products')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .send({
        title: 'Limited Keyboard',
        slug: 'limited-keyboard',
        categoryId,
        status: 'ACTIVE',
        variants: [{ sku: 'KEY-01', title: 'Tactile', priceCents: 15900, stock: 5 }],
      });
    const productId = created.body.product.id as string;
    const variantId = created.body.product.variants[0].id as string;

    // Cannot decrement stock below 0.
    const overDecrement = await request(app)
      .patch(`/api/v1/seller/products/${productId}/variants/${variantId}/stock`)
      .set('Authorization', `Bearer ${sellerAToken}`)
      .send({ delta: -6 });
    expect(overDecrement.status).toBe(409);

    // Concurrent reservation of 3 units twice against stock=5: only one succeeds.
    const catalogService = new CatalogService(db);
    const results = await Promise.allSettled([
      catalogService.reserveVariantStock(variantId, 3),
      catalogService.reserveVariantStock(variantId, 3),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(ConflictError);

    // Stock cannot be reduced below reservedStock (3).
    const reduceBelowReserved = await request(app)
      .patch(`/api/v1/seller/products/${productId}/variants/${variantId}/stock`)
      .set('Authorization', `Bearer ${sellerAToken}`)
      .send({ delta: -3 });
    expect(reduceBelowReserved.status).toBe(409);
  });
});
