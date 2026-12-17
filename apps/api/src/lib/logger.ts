import pino from 'pino';
import { env } from '../config/env.js';

export const logger = pino({
  name: 'marketsphere-api',
  level: env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL,
  base: {
    service: 'api',
    environment: env.NODE_ENV,
  },
  timestamp: pino.stdTimeFunctions.isoTime,
});
