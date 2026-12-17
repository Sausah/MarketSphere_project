import { HealthCheckResponseSchema, ReadinessCheckResponseSchema } from '@marketsphere/shared';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';

describe('MarketSphere API health & foundation routes', () => {
  it('GET /health returns 200 with valid HealthCheckResponse', async () => {
    const app = createApp();
    const res = await request(app).get('/health');

    expect(res.status).toBe(200);
    expect(res.headers['x-request-id']).toBeDefined();
    const parsed = HealthCheckResponseSchema.parse(res.body);
    expect(parsed.status).toBe('ok');
    expect(parsed.service).toBe('marketsphere-api');
  });

  it('GET /ready returns 200 when Postgres and Redis are healthy', async () => {
    const app = createApp({
      healthDeps: {
        checkDb: async () => ({ ok: true, latencyMs: 2 }),
        checkRedis: async () => ({ ok: true, latencyMs: 1 }),
      },
    });

    const res = await request(app).get('/ready');
    expect(res.status).toBe(200);
    const parsed = ReadinessCheckResponseSchema.parse(res.body);
    expect(parsed.status).toBe('ok');
    expect(parsed.checks.postgres?.status).toBe('up');
    expect(parsed.checks.redis?.status).toBe('up');
  });

  it('GET /ready returns 503 when a dependency is down', async () => {
    const app = createApp({
      healthDeps: {
        checkDb: async () => ({ ok: true, latencyMs: 3 }),
        checkRedis: async () => ({ ok: false, latencyMs: 5, error: 'Connection refused' }),
      },
    });

    const res = await request(app).get('/ready');
    expect(res.status).toBe(503);
    const parsed = ReadinessCheckResponseSchema.parse(res.body);
    expect(parsed.status).toBe('degraded');
    expect(parsed.checks.postgres?.status).toBe('up');
    expect(parsed.checks.redis?.status).toBe('down');
    expect(parsed.checks.redis?.message).toBe('Connection refused');
  });

  it('GET /docs.json serves OpenAPI 3.0 specification', async () => {
    const app = createApp();
    const res = await request(app).get('/docs.json');

    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe('3.0.3');
    expect(res.body.paths['/health']).toBeDefined();
    expect(res.body.paths['/ready']).toBeDefined();
  });

  it('returns structured 404 JSON for unknown routes', async () => {
    const app = createApp();
    const res = await request(app).get('/non-existent-route');

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect(res.body.error.requestId).toBeDefined();
  });
});
