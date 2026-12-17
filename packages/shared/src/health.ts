import { z } from 'zod';

export const DependencyStatusSchema = z.object({
  status: z.enum(['up', 'down', 'degraded']),
  latencyMs: z.number().nonnegative().optional(),
  message: z.string().optional(),
});

export type DependencyStatus = z.infer<typeof DependencyStatusSchema>;

export const HealthCheckResponseSchema = z.object({
  status: z.enum(['ok', 'degraded', 'error']),
  service: z.string(),
  version: z.string(),
  environment: z.string(),
  timestamp: z.string(),
  uptimeSeconds: z.number().nonnegative(),
});

export type HealthCheckResponse = z.infer<typeof HealthCheckResponseSchema>;

export const ReadinessCheckResponseSchema = HealthCheckResponseSchema.extend({
  checks: z.record(z.string(), DependencyStatusSchema),
});

export type ReadinessCheckResponse = z.infer<typeof ReadinessCheckResponseSchema>;
