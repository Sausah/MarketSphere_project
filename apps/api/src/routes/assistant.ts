import { AskAssistantSchema, ReviewAiProposalSchema, ValidationError } from '@marketsphere/shared';
import { Router } from 'express';
import { asyncHandler } from '../lib/asyncHandler.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import type { AssistantService } from '../services/assistant.service.js';

export function createAssistantRouter(assistantService: AssistantService): Router {
  const router = Router();

  router.post(
    '/assistant/ask',
    authenticate,
    validateBody(AskAssistantSchema),
    asyncHandler(async (req, res) => {
      const response = await assistantService.ask(req.user!.id, req.body);
      res.status(200).json(response);
    }),
  );

  router.get(
    '/assistant/proposals',
    authenticate,
    asyncHandler(async (req, res) => {
      const proposals = await assistantService.listProposals(req.user!);
      res.status(200).json({ proposals });
    }),
  );

  router.post(
    '/admin/assistant/proposals/:proposalId/decision',
    authenticate,
    requireRole('ADMIN'),
    validateBody(ReviewAiProposalSchema),
    asyncHandler(async (req, res) => {
      const proposalId = req.params.proposalId;
      if (typeof proposalId !== 'string' || proposalId.length === 0) {
        throw new ValidationError('Missing proposalId parameter');
      }
      const proposal = await assistantService.decideProposal(
        req.user!,
        proposalId,
        req.body.decision,
        req.body.reviewNote,
      );
      res.status(200).json({ proposal });
    }),
  );

  return router;
}
