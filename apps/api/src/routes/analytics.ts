import { Router } from 'express';
import { asyncHandler } from '../lib/asyncHandler.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import type { AnalyticsService } from '../services/analytics.service.js';

export function createAnalyticsRouter(analyticsService: AnalyticsService): Router {
  const router = Router();

  router.get(
    '/seller/analytics',
    authenticate,
    requireRole('SELLER'),
    asyncHandler(async (req, res) => {
      const analytics = await analyticsService.getSellerAnalytics(req.user!.id);
      res.status(200).json({ analytics });
    }),
  );

  router.get(
    '/admin/analytics',
    authenticate,
    requireRole('ADMIN'),
    asyncHandler(async (_req, res) => {
      const analytics = await analyticsService.getAdminAnalytics();
      res.status(200).json({ analytics });
    }),
  );

  router.get(
    '/admin/audit-logs',
    authenticate,
    requireRole('ADMIN'),
    asyncHandler(async (req, res) => {
      const rawLimit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 50;
      const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(100, rawLimit) : 50;
      const auditLogs = await analyticsService.listAuditLogs(limit);
      res.status(200).json({ auditLogs });
    }),
  );

  return router;
}
