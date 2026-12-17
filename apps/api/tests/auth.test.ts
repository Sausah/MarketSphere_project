import { AuthResponseSchema } from '@marketsphere/shared';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { InMemoryMarketplaceDb } from './helpers/inMemoryDb.js';

describe('Assessment 01: Auth, JWT rotation & profile endpoints', () => {
  it('registers a buyer, enforces email uniqueness, and rejects ADMIN self-signup', async () => {
    const db = new InMemoryMarketplaceDb();
    const app = createApp({ db });

    const registerRes = await request(app).post('/api/v1/auth/register').send({
      email: 'Buyer@Example.com',
      password: 'StrongPassword123!',
      fullName: 'Aarav Mehta',
    });

    expect(registerRes.status).toBe(201);
    const parsed = AuthResponseSchema.parse(registerRes.body);
    expect(parsed.user.email).toBe('buyer@example.com');
    expect(parsed.user.role).toBe('BUYER');

    const duplicateRes = await request(app).post('/api/v1/auth/register').send({
      email: 'buyer@example.com',
      password: 'StrongPassword123!',
      fullName: 'Duplicate Buyer',
    });
    expect(duplicateRes.status).toBe(409);

    const adminSignupRes = await request(app).post('/api/v1/auth/register').send({
      email: 'rogue@example.com',
      password: 'StrongPassword123!',
      fullName: 'Rogue Admin',
      role: 'ADMIN',
    });
    expect(adminSignupRes.status).toBe(400);
  });

  it('logs in valid users, rejects wrong passwords, and serves /api/v1/auth/me', async () => {
    const db = new InMemoryMarketplaceDb();
    const app = createApp({ db });

    await request(app).post('/api/v1/auth/register').send({
      email: 'shopper@example.com',
      password: 'StrongPassword123!',
      fullName: 'Priya Nair',
    });

    const badLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'shopper@example.com',
      password: 'WrongPassword!',
    });
    expect(badLogin.status).toBe(401);

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'shopper@example.com',
      password: 'StrongPassword123!',
    });
    expect(loginRes.status).toBe(200);
    const { tokens } = AuthResponseSchema.parse(loginRes.body);

    const unauthMe = await request(app).get('/api/v1/auth/me');
    expect(unauthMe.status).toBe(401);

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${tokens.accessToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe('shopper@example.com');
  });

  it('rotates refresh tokens and revokes all user sessions on token reuse', async () => {
    const db = new InMemoryMarketplaceDb();
    const app = createApp({ db });

    const registerRes = await request(app).post('/api/v1/auth/register').send({
      email: 'rotate@example.com',
      password: 'StrongPassword123!',
      fullName: 'Token Tester',
    });
    const initialTokens = registerRes.body.tokens;

    const refreshRes = await request(app).post('/api/v1/auth/refresh').send({
      refreshToken: initialTokens.refreshToken,
    });
    expect(refreshRes.status).toBe(200);
    const rotatedTokens = refreshRes.body.tokens;
    expect(rotatedTokens.refreshToken).not.toBe(initialTokens.refreshToken);

    // Replaying the already-rotated initial token triggers reuse detection.
    const replayRes = await request(app).post('/api/v1/auth/refresh').send({
      refreshToken: initialTokens.refreshToken,
    });
    expect(replayRes.status).toBe(401);

    // Subsequent use of the rotated token is also revoked because all sessions were invalidated.
    const afterReuseRes = await request(app).post('/api/v1/auth/refresh').send({
      refreshToken: rotatedTokens.refreshToken,
    });
    expect(afterReuseRes.status).toBe(401);
  });

  it('revokes refresh token on logout', async () => {
    const db = new InMemoryMarketplaceDb();
    const app = createApp({ db });

    const registerRes = await request(app).post('/api/v1/auth/register').send({
      email: 'logout@example.com',
      password: 'StrongPassword123!',
      fullName: 'Logout User',
    });
    const { refreshToken } = registerRes.body.tokens;

    const logoutRes = await request(app).post('/api/v1/auth/logout').send({ refreshToken });
    expect(logoutRes.status).toBe(204);

    const refreshAfterLogout = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken });
    expect(refreshAfterLogout.status).toBe(401);
  });
});
