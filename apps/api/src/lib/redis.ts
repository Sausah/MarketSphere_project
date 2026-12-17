import { Redis } from 'ioredis';
import { env } from '../config/env.js';

let redisClient: Redis | null = null;

export function getRedisClient(): Redis {
  if (!redisClient) {
    redisClient = new Redis(env.REDIS_URL, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      enableReadyCheck: true,
    });
  }
  return redisClient;
}

export async function checkRedisHealth(): Promise<{
  ok: boolean;
  latencyMs: number;
  error?: string;
}> {
  const started = Date.now();
  const client = getRedisClient();

  try {
    if (client.status === 'wait') {
      await client.connect();
    }
    const response = await client.ping();
    if (response !== 'PONG') {
      return {
        ok: false,
        latencyMs: Date.now() - started,
        error: `Unexpected Redis PING response: ${response}`,
      };
    }
    return { ok: true, latencyMs: Date.now() - started };
  } catch (error) {
    return {
      ok: false,
      latencyMs: Date.now() - started,
      error: error instanceof Error ? error.message : 'Unknown Redis error',
    };
  }
}

export async function closeRedisClient(): Promise<void> {
  if (redisClient) {
    await redisClient.quit().catch(() => {
      redisClient?.disconnect();
    });
    redisClient = null;
  }
}
