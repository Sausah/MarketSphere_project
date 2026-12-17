import { Worker, type Job } from 'bullmq';
import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';
import type { MarketplaceJobName } from '../lib/queue.js';

export async function processMarketplaceJob(
  name: MarketplaceJobName,
  payload: Record<string, unknown>,
): Promise<{ handled: true; jobName: MarketplaceJobName }> {
  logger.info({
    message: 'Processed marketplace background job',
    jobName: name,
    payload,
  });

  return { handled: true, jobName: name };
}

export function createMarketplaceWorker(): Worker {
  const redisUrl = new URL(env.REDIS_URL);
  return new Worker(
    'marketsphere-events',
    async (job: Job) => processMarketplaceJob(job.name as MarketplaceJobName, job.data),
    {
      connection: {
        host: redisUrl.hostname,
        port: Number(redisUrl.port || 6379),
        ...(redisUrl.password ? { password: redisUrl.password } : {}),
        maxRetriesPerRequest: null,
      },
    },
  );
}
