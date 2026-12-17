import { Queue } from 'bullmq';
import { env } from '../config/env.js';
import { logger } from './logger.js';

export type MarketplaceJobName =
  'order.confirmed' | 'vendor_order.status_updated' | 'review.submitted';

export interface MarketplaceJobQueue {
  enqueue(name: MarketplaceJobName, payload: Record<string, unknown>): Promise<void>;
  close(): Promise<void>;
}

export interface RecordedJob {
  name: MarketplaceJobName;
  payload: Record<string, unknown>;
  enqueuedAt: Date;
}

export class InMemoryJobQueue implements MarketplaceJobQueue {
  public readonly jobs: RecordedJob[] = [];

  async enqueue(name: MarketplaceJobName, payload: Record<string, unknown>): Promise<void> {
    this.jobs.push({ name, payload, enqueuedAt: new Date() });
  }

  async close(): Promise<void> {
    // Nothing to close for in-memory queue.
  }
}

export class BullMqJobQueue implements MarketplaceJobQueue {
  private queue: Queue | null = null;

  private getQueue(): Queue {
    if (!this.queue) {
      const redisUrl = new URL(env.REDIS_URL);
      this.queue = new Queue('marketsphere-events', {
        connection: {
          host: redisUrl.hostname,
          port: Number(redisUrl.port || 6379),
          ...(redisUrl.password ? { password: redisUrl.password } : {}),
          lazyConnect: true,
          maxRetriesPerRequest: null,
        },
        defaultJobOptions: {
          attempts: 3,
          backoff: { type: 'exponential', delay: 1000 },
          removeOnComplete: 100,
          removeOnFail: 200,
        },
      });
    }
    return this.queue;
  }

  async enqueue(name: MarketplaceJobName, payload: Record<string, unknown>): Promise<void> {
    if (env.NODE_ENV === 'test') {
      return;
    }

    try {
      await this.getQueue().add(name, payload);
    } catch (error) {
      // Queue failures must degrade gracefully without failing transactional HTTP requests.
      logger.warn({
        message: 'Failed to enqueue BullMQ job; continuing gracefully',
        jobName: name,
        err: error instanceof Error ? error.message : String(error),
      });
    }
  }

  async close(): Promise<void> {
    if (this.queue) {
      await this.queue.close();
      this.queue = null;
    }
  }
}
