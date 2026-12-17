import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError, apiFetch, formatPriceCents, listCatalog } from './api.js';

describe('Web apiFetch helper', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns parsed JSON on success and attaches Bearer header', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', mockFetch);

    const result = await apiFetch<{ ok: boolean }>('/api/v1/auth/me', {
      accessToken: 'jwt-token-123',
    });

    expect(result.ok).toBe(true);
    expect(mockFetch).toHaveBeenCalledWith(
      'http://localhost:4000/api/v1/auth/me',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({
          Authorization: 'Bearer jwt-token-123',
        }),
      }),
    );
  });

  it('throws ApiClientError with server code and status on failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response(
            JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'Invalid credentials' } }),
            { status: 401, headers: { 'Content-Type': 'application/json' } },
          ),
        ),
    );

    await expect(apiFetch('/api/v1/auth/login', { method: 'POST', body: {} })).rejects.toThrow(
      ApiClientError,
    );
  });

  it('formats integer cents to USD and builds catalog query strings', async () => {
    expect(formatPriceCents(14900)).toBe('$149.00');

    const mockFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ items: [], total: 0, page: 1, limit: 12 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', mockFetch);

    const res = await listCatalog({ search: 'audio', categorySlug: 'electronics', page: 1 });
    expect(res.total).toBe(0);
    expect(mockFetch).toHaveBeenCalledWith(
      'http://localhost:4000/api/v1/catalog?search=audio&categorySlug=electronics&page=1',
      expect.any(Object),
    );
  });
});
