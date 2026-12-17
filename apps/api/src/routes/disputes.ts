import { OpenDisputeSchema, ResolveDisputeSchema, ValidationError } from '@marketsphere/shared';
import { Router } from 'express';
import { asyncHandler } from '../lib/asyncHandler.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import type { DisputeService } from '../services/dispute.service.js';

export function createDisputeRouter(disputeService: DisputeService): Router {
  const router = Router();

  router.post(
    '/disputes',
    authenticate,
    validateBody(OpenDisputeSchema),
    asyncHandler(async (req, res) => {
      const dispute = await disputeService.openDispute(req.user!.id, req.body);
      res.status(201).json({ dispute });
    }),
  );

  router.get(
    '/disputes',
    authenticate,
    asyncHandler(async (req, res) => {
      const disputes = await disputeService.listDisputes(req.user!);
      res.status(200).json({ disputes });
    }),
  );

  router.post(
    '/admin/disputes/:disputeId/resolve',
    authenticate,
    requireRole('ADMIN'),
    validateBody(ResolveDisputeSchema),
    asyncHandler(async (req, res) => {
      const disputeId = req.params.disputeId;
      if (typeof disputeId !== 'string' || disputeId.length === 0) {
        throw new ValidationError('Missing disputeId parameter');
      }
      const dispute = await disputeService.resolveDispute(
        req.user!.id,
        disputeId,
        req.body.decision,
        req.body.resolutionNote,
      );
      res.status(200).json({ dispute });
    }),
  );

  return router;
}
