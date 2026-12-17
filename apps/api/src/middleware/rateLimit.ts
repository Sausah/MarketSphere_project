import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';
import { getRedisClient } from '../lib/redis.js';

export interface RateLimitDecision {
  count: number;
  resetAtMs: number;
}

export interface RateLimitStore {
  increment(key: string, windowMs: number): Promise<RateLimitDecision>;
}

export class InMemoryRateLimitStore implements RateLimitStore {
  private readonly buckets = new Map<string, { count: number; resetAtMs: number }>();

  async increment(key: string, windowMs: number): Promise<RateLimitDecision> {
    const now = Date.now();
    const existing = this.buckets.get(key);
    if (!existing || existing.resetAtMs <= now) {
      const next = { count: 1, resetAtMs: now + windowMs };
      this.buckets.set(key, next);
      return next;
    }
    existing.count += 1;
    return { ...existing };
  }
}

export class RedisRateLimitStore implements RateLimitStore {
  private readonly fallback = new InMemoryRateLimitStore();

  async increment(key: string, windowMs: number): Promise<RateLimitDecision> {
    if (env.NODE_ENV === 'test') {
      return this.fallback.increment(key, windowMs);
    }

    try {
      const client = getRedisClient();
      if (client.status === 'wait') {
        await client.connect();
      }
      const count = await client.incr(key);
      if (count === 1) {
        await client.pexpire(key, windowMs);
      }
      const ttl = await client.pttl(key);
      return {
        count,
        resetAtMs: Date.now() + (ttl > 0 ? ttl : windowMs),
      };
    } catch (error) {
      logger.warn({
        message: 'Redis rate limit store unavailable; degrading to in-memory limiter',
        err: error instanceof Error ? error.message : String(error),
      });
      return this.fallback.increment(key, windowMs);
    }
  }
}

export interface RateLimiterOptions {
  windowMs: number;
  max: number;
  keyPrefix: string;
  store?: RateLimitStore;
}

export function createRateLimiter(options: RateLimiterOptions): RequestHandler {
  const store = options.store ?? new RedisRateLimitStore();

  return (req: Request, res: Response, next: NextFunction): void => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `rl:${options.keyPrefix}:${clientIp}`;

    void store
      .increment(key, options.windowMs)
      .then((decision) => {
        const remaining = Math.max(0, options.max - decision.count);
        res.setHeader('X-RateLimit-Limit', String(options.max));
        res.setHeader('X-RateLimit-Remaining', String(remaining));

        if (decision.count > options.max) {
          const retryAfterSeconds = Math.max(
            1,
            Math.ceil((decision.resetAtMs - Date.now()) / 1000),
          );
          res.setHeader('Retry-After', String(retryAfterSeconds));
          res.status(429).json({
            error: {
              code: 'TOO_MANY_REQUESTS',
              message: 'Rate limit exceeded. Please retry later.',
              requestId: res.locals.requestId,
            },
          });
          return;
        }

        next();
      })
      .catch(next);
  };
}
