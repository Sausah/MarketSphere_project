import { checkDatabaseHealth } from '@marketsphere/db';
import type { HealthCheckResponse, ReadinessCheckResponse } from '@marketsphere/shared';
import { Router } from 'express';
import { env } from '../config/env.js';
import { checkRedisHealth } from '../lib/redis.js';

export interface DependencyCheckResult {
  ok: boolean;
  latencyMs: number;
  error?: string;
}

export interface HealthRouterDeps {
  checkDb?: () => Promise<DependencyCheckResult>;
  checkRedis?: () => Promise<DependencyCheckResult>;
}

const SERVICE_NAME = 'marketsphere-api';
const SERVICE_VERSION = '0.1.0';

export function createHealthRouter(deps: HealthRouterDeps = {}): Router {
  const router = Router();
  const checkDb = deps.checkDb ?? checkDatabaseHealth;
  const checkRedis = deps.checkRedis ?? checkRedisHealth;

  router.get('/health', (_req, res) => {
    const payload: HealthCheckResponse = {
      status: 'ok',
      service: SERVICE_NAME,
      version: SERVICE_VERSION,
      environment: env.NODE_ENV,
      timestamp: new Date().toISOString(),
      uptimeSeconds: Number(process.uptime().toFixed(3)),
    };
    res.status(200).json(payload);
  });

  router.get('/ready', async (_req, res) => {
    const [dbResult, redisResult] = await Promise.all([checkDb(), checkRedis()]);
    const allReady = dbResult.ok && redisResult.ok;

    const payload: ReadinessCheckResponse = {
      status: allReady ? 'ok' : 'degraded',
      service: SERVICE_NAME,
      version: SERVICE_VERSION,
      environment: env.NODE_ENV,
      timestamp: new Date().toISOString(),
      uptimeSeconds: Number(process.uptime().toFixed(3)),
      checks: {
        postgres: {
          status: dbResult.ok ? 'up' : 'down',
          latencyMs: dbResult.latencyMs,
          ...(dbResult.error ? { message: dbResult.error } : {}),
        },
        redis: {
          status: redisResult.ok ? 'up' : 'down',
          latencyMs: redisResult.latencyMs,
          ...(redisResult.error ? { message: redisResult.error } : {}),
        },
      },
    };

    res.status(allReady ? 200 : 503).json(payload);
  });

  return router;
}
