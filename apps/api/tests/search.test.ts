import { SemanticSearchResponseSchema } from '@marketsphere/shared';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { AiSearchClient } from '../src/lib/aiClient.js';
import { InMemoryMarketplaceDb } from './helpers/inMemoryDb.js';

async function seedSearchableCatalog(db: InMemoryMarketplaceDb) {
  await db.seedAdmin('admin@marketsphere.local', 'AdminPassword123!');
  const baseApp = createApp({ db });

  const adminLogin = await request(baseApp).post('/api/v1/auth/login').send({
    email: 'admin@marketsphere.local',
    password: 'AdminPassword123!',
  });
  const adminToken = adminLogin.body.tokens.accessToken as string;

  const catRes = await request(baseApp)
    .post('/api/v1/admin/categories')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ name: 'Audio', slug: 'audio' });
  const categoryId = catRes.body.category.id as string;

  const sellerReg = await request(baseApp).post('/api/v1/auth/register').send({
    email: 'audioseller@example.com',
    password: 'StrongPassword123!',
    fullName: 'Audio Pro',
    role: 'SELLER',
  });
  const sellerToken = sellerReg.body.tokens.accessToken as string;

  const onboard = await request(baseApp)
    .post('/api/v1/sellers/onboard')
    .set('Authorization', `Bearer ${sellerToken}`)
    .send({ storeName: 'Audio Pro', slug: 'audio-pro' });

  await request(baseApp)
    .patch(`/api/v1/admin/sellers/${onboard.body.seller.id}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ status: 'APPROVED' });

  const headphones = await request(baseApp)
    .post('/api/v1/seller/products')
    .set('Authorization', `Bearer ${sellerToken}`)
    .send({
      title: 'Studio Wireless Headphones',
      slug: 'studio-wireless-headphones',
      categoryId,
      description: 'Active noise cancelling over-ear wireless sound',
      status: 'ACTIVE',
      variants: [{ sku: 'HEAD-100', title: 'Black', priceCents: 19900, stock: 12 }],
    });

  const lamp = await request(baseApp)
    .post('/api/v1/seller/products')
    .set('Authorization', `Bearer ${sellerToken}`)
    .send({
      title: 'Ceramic Table Lamp',
      slug: 'ceramic-table-lamp',
      categoryId,
      description: 'Warm bedside reading light',
      status: 'ACTIVE',
      variants: [{ sku: 'LAMP-100', title: 'Cream', priceCents: 7900, stock: 8 }],
    });

  return {
    headphonesId: headphones.body.product.id as string,
    lampId: lamp.body.product.id as string,
  };
}

describe('Assessment 06: Semantic Search & Graceful Degradation', () => {
  it('returns semantic AI rankings when AI service responds', async () => {
    const db = new InMemoryMarketplaceDb();
    const { headphonesId, lampId } = await seedSearchableCatalog(db);

    const mockAiClient: AiSearchClient = {
      rankCandidates: async () => [
        { productId: headphonesId, score: 0.91 },
        { productId: lampId, score: 0.05 },
      ],
    };

    const app = createApp({ db, aiClient: mockAiClient });
    const res = await request(app).get('/api/v1/search/semantic?q=noise+cancelling+sound');

    expect(res.status).toBe(200);
    const parsed = SemanticSearchResponseSchema.parse(res.body);
    expect(parsed.mode).toBe('semantic');
    expect(parsed.degraded).toBe(false);
    expect(parsed.results[0]?.product.id).toBe(headphonesId);
    expect(parsed.results[0]?.score).toBe(0.91);
  });

  it('degrades gracefully to lexical_fallback when AI service is unavailable', async () => {
    const db = new InMemoryMarketplaceDb();
    const { headphonesId } = await seedSearchableCatalog(db);

    const unavailableAiClient: AiSearchClient = {
      rankCandidates: async () => null,
    };

    const app = createApp({ db, aiClient: unavailableAiClient });
    const res = await request(app).get('/api/v1/search/semantic?q=wireless+headphones');

    expect(res.status).toBe(200);
    const parsed = SemanticSearchResponseSchema.parse(res.body);
    expect(parsed.mode).toBe('lexical_fallback');
    expect(parsed.degraded).toBe(true);
    expect(parsed.results).toHaveLength(1);
    expect(parsed.results[0]?.product.id).toBe(headphonesId);
  });
});
