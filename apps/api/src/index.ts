import { prisma } from '@marketsphere/db';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './lib/logger.js';
import { closeRedisClient } from './lib/redis.js';

const app = createApp();

const server = app.listen(env.API_PORT, env.API_HOST, () => {
  logger.info({
    message: 'MarketSphere API listening',
    host: env.API_HOST,
    port: env.API_PORT,
  });
});

async function shutdown(signal: string): Promise<void> {
  logger.info({ message: `Received ${signal}, shutting down gracefully` });
  server.close(async () => {
    await Promise.allSettled([prisma.$disconnect(), closeRedisClient()]);
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
