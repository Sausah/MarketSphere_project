import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { InMemoryAppCache } from '../src/lib/cache.js';
import { InMemoryRateLimitStore } from '../src/middleware/rateLimit.js';
import { InMemoryMarketplaceDb } from './helpers/inMemoryDb.js';

describe('Assessment 09: Rate Limiting, Catalog Caching & Security Hardening', () => {
  it('enforces auth rate limits with 429 + Retry-After and sets Helmet security headers', async () => {
    const db = new InMemoryMarketplaceDb();
    const store = new InMemoryRateLimitStore();
    const app = createApp({
      db,
      authRateLimit: { windowMs: 60_000, max: 2, store },
    });

    const first = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'missing@example.com', password: 'wrong' });
    expect(first.status).toBe(401);
    expect(first.headers['x-powered-by']).toBeUndefined();
    expect(first.headers['x-content-type-options']).toBe('nosniff');
    expect(first.headers['x-ratelimit-limit']).toBe('2');
    expect(first.headers['x-ratelimit-remaining']).toBe('1');

    const second = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'missing@example.com', password: 'wrong' });
    expect(second.status).toBe(401);
    expect(second.headers['x-ratelimit-remaining']).toBe('0');

    const third = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'missing@example.com', password: 'wrong' });
    expect(third.status).toBe(429);
    expect(third.headers['retry-after']).toBeDefined();
    expect(third.body.error.code).toBe('TOO_MANY_REQUESTS');
  });

  it('caches catalog queries and invalidates on category or product writes', async () => {
    const db = new InMemoryMarketplaceDb();
    await db.seedAdmin('admin@marketsphere.local', 'AdminPassword123!');
    const cache = new InMemoryAppCache();
    const app = createApp({ db, cache });

    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'admin@marketsphere.local',
      password: 'AdminPassword123!',
    });
    const adminToken = adminLogin.body.tokens.accessToken as string;

    // First categories request is a cache miss; second is a cache hit.
    await request(app).get('/api/v1/categories');
    expect(cache.misses).toBe(1);
    expect(cache.hits).toBe(0);

    await request(app).get('/api/v1/categories');
    expect(cache.hits).toBe(1);

    // Creating a new category invalidates catalog:* keys.
    const catRes = await request(app)
      .post('/api/v1/admin/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Books', slug: 'books' });
    expect(catRes.status).toBe(201);

    const afterInvalidate = await request(app).get('/api/v1/categories');
    expect(afterInvalidate.body.categories).toHaveLength(1);
    expect(cache.misses).toBe(2);
  });
});
