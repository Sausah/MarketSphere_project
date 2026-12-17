import { HealthCheckResponseSchema } from '@marketsphere/shared';
import { describe, expect, it } from 'vitest';
import { GET } from './route.js';

describe('Web /api/health route', () => {
  it('returns 200 with HealthCheckResponse payload', async () => {
    const response = await GET();
    expect(response.status).toBe(200);

    const body = await response.json();
    const parsed = HealthCheckResponseSchema.parse(body);
    expect(parsed.status).toBe('ok');
    expect(parsed.service).toBe('marketsphere-web');
  });
});
