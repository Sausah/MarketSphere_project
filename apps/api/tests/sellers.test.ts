import { ForbiddenError } from '@marketsphere/shared';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { assertSellerOwnership } from '../src/middleware/auth.js';
import { InMemoryMarketplaceDb } from './helpers/inMemoryDb.js';

describe('Assessment 01: RBAC, Seller Onboarding & Ownership', () => {
  it('promotes BUYER to SELLER on transactional onboarding and enforces slug uniqueness', async () => {
    const db = new InMemoryMarketplaceDb();
    const app = createApp({ db });

    const buyerRes = await request(app).post('/api/v1/auth/register').send({
      email: 'merchant1@example.com',
      password: 'StrongPassword123!',
      fullName: 'Merchant One',
      role: 'BUYER',
    });
    const buyerToken = buyerRes.body.tokens.accessToken;

    // Buyer cannot read /sellers/me before becoming a seller.
    const blockedGet = await request(app)
      .get('/api/v1/sellers/me')
      .set('Authorization', `Bearer ${buyerToken}`);
    expect(blockedGet.status).toBe(403);

    const onboardRes = await request(app)
      .post('/api/v1/sellers/onboard')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        storeName: 'Orion Audio',
        slug: 'orion-audio',
        description: 'Studio headphones & monitors',
      });

    expect(onboardRes.status).toBe(201);
    expect(onboardRes.body.seller.status).toBe('PENDING');

    // User role in database was promoted to SELLER.
    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${buyerToken}`);
    expect(meRes.body.user.role).toBe('SELLER');

    // Re-login issues a token carrying the promoted SELLER role.
    const relogin = await request(app).post('/api/v1/auth/login').send({
      email: 'merchant1@example.com',
      password: 'StrongPassword123!',
    });
    const sellerToken = relogin.body.tokens.accessToken;

    const patchRes = await request(app)
      .patch('/api/v1/sellers/me')
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({ storeName: 'Orion Pro Audio' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.seller.storeName).toBe('Orion Pro Audio');

    // Second user cannot reuse the same store slug.
    const buyer2Res = await request(app).post('/api/v1/auth/register').send({
      email: 'merchant2@example.com',
      password: 'StrongPassword123!',
      fullName: 'Merchant Two',
      role: 'SELLER',
    });
    const slugConflict = await request(app)
      .post('/api/v1/sellers/onboard')
      .set('Authorization', `Bearer ${buyer2Res.body.tokens.accessToken}`)
      .send({
        storeName: 'Copycat Store',
        slug: 'orion-audio',
      });
    expect(slugConflict.status).toBe(409);
  });

  it('enforces ADMIN-only seller review routes and blocks non-admin users', async () => {
    const db = new InMemoryMarketplaceDb();
    await db.seedAdmin('admin@marketsphere.local', 'AdminPassword123!');
    const app = createApp({ db });

    const sellerReg = await request(app).post('/api/v1/auth/register').send({
      email: 'vendor@example.com',
      password: 'StrongPassword123!',
      fullName: 'Vendor Owner',
      role: 'SELLER',
    });
    const sellerToken = sellerReg.body.tokens.accessToken;

    const onboardRes = await request(app)
      .post('/api/v1/sellers/onboard')
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({
        storeName: 'Vendor Hub',
        slug: 'vendor-hub',
      });
    const sellerId = onboardRes.body.seller.id;

    // Seller is forbidden from admin endpoints.
    const forbiddenList = await request(app)
      .get('/api/v1/admin/sellers')
      .set('Authorization', `Bearer ${sellerToken}`);
    expect(forbiddenList.status).toBe(403);

    const forbiddenApprove = await request(app)
      .patch(`/api/v1/admin/sellers/${sellerId}/status`)
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({ status: 'APPROVED' });
    expect(forbiddenApprove.status).toBe(403);

    // Admin signs in and approves the seller.
    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'admin@marketsphere.local',
      password: 'AdminPassword123!',
    });
    const adminToken = adminLogin.body.tokens.accessToken;

    const adminList = await request(app)
      .get('/api/v1/admin/sellers?status=PENDING')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminList.status).toBe(200);
    expect(adminList.body.sellers).toHaveLength(1);

    const approveRes = await request(app)
      .patch(`/api/v1/admin/sellers/${sellerId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'APPROVED' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.seller.status).toBe('APPROVED');
  });

  it('enforces seller resource ownership in assertSellerOwnership', () => {
    expect(() =>
      assertSellerOwnership({ id: 'usr_1', email: 'a@b.com', role: 'SELLER' }, 'usr_1'),
    ).not.toThrow();

    expect(() =>
      assertSellerOwnership({ id: 'usr_1', email: 'a@b.com', role: 'SELLER' }, 'usr_2'),
    ).toThrow(ForbiddenError);

    expect(() =>
      assertSellerOwnership({ id: 'adm_1', email: 'adm@b.com', role: 'ADMIN' }, 'usr_2'),
    ).not.toThrow();
  });
});
