import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ path: '../../.env' });
dotenv.config();

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  API_PORT: z.coerce.number().int().positive().default(4000),
  API_HOST: z.string().default('0.0.0.0'),
  CORS_ORIGIN: z.string().default('http://localhost:3000'),
  DATABASE_URL: z
    .string()
    .default(
      'postgresql://marketsphere:marketsphere_dev_password@localhost:5432/marketsphere?schema=public',
    ),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  JWT_ACCESS_SECRET: z
    .string()
    .min(16)
    .default('dev-only-access-secret-change-in-production-32chars'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(16)
    .default('dev-only-refresh-secret-change-in-production-32chars'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  PAYMENT_PROVIDER: z.string().default('sandbox_mock'),
  WEBHOOK_SIGNING_SECRET: z.string().min(16).default('dev-only-webhook-signing-secret-32chars'),
  AI_SERVICE_URL: z.string().url().default('http://localhost:8000'),
  AI_TIMEOUT_MS: z.coerce.number().int().positive().default(1500),
});

export type ApiEnv = z.infer<typeof EnvSchema>;

export function loadEnv(overrides?: Partial<Record<string, string>>): ApiEnv {
  return EnvSchema.parse({ ...process.env, ...overrides });
}

export const env = loadEnv();
