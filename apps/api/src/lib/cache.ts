import { env } from '../config/env.js';
import { logger } from './logger.js';
import { getRedisClient } from './redis.js';

export interface AppCache {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, ttlMs: number): Promise<void>;
  invalidatePrefix(prefix: string): Promise<void>;
}

export class InMemoryAppCache implements AppCache {
  private readonly store = new Map<string, { value: unknown; expiresAtMs: number }>();
  public hits = 0;
  public misses = 0;

  async get<T>(key: string): Promise<T | null> {
    const entry = this.store.get(key);
    if (!entry || entry.expiresAtMs <= Date.now()) {
      if (entry) this.store.delete(key);
      this.misses += 1;
      return null;
    }
    this.hits += 1;
    return entry.value as T;
  }

  async set<T>(key: string, value: T, ttlMs: number): Promise<void> {
    this.store.set(key, { value, expiresAtMs: Date.now() + ttlMs });
  }

  async invalidatePrefix(prefix: string): Promise<void> {
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
      }
    }
  }
}

export class RedisAppCache implements AppCache {
  async get<T>(key: string): Promise<T | null> {
    if (env.NODE_ENV === 'test') return null;

    try {
      const client = getRedisClient();
      if (client.status === 'wait') {
        await client.connect();
      }
      const raw = await client.get(key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch (error) {
      logger.warn({
        message: 'Redis cache get failed; continuing without cache',
        key,
        err: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
  }

  async set<T>(key: string, value: T, ttlMs: number): Promise<void> {
    if (env.NODE_ENV === 'test') return;

    try {
      const client = getRedisClient();
      if (client.status === 'wait') {
        await client.connect();
      }
      await client.set(key, JSON.stringify(value), 'PX', ttlMs);
    } catch {
      // Cache write failures degrade gracefully.
    }
  }

  async invalidatePrefix(prefix: string): Promise<void> {
    if (env.NODE_ENV === 'test') return;

    try {
      const client = getRedisClient();
      if (client.status === 'wait') {
        await client.connect();
      }
      const keys = await client.keys(`${prefix}*`);
      if (keys.length > 0) {
        await client.del(...keys);
      }
    } catch {
      // Cache invalidation failures degrade gracefully.
    }
  }
}
