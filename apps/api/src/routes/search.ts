import { SemanticSearchQuerySchema } from '@marketsphere/shared';
import { Router } from 'express';
import { asyncHandler } from '../lib/asyncHandler.js';
import type { SearchService } from '../services/search.service.js';

export function createSearchRouter(searchService: SearchService): Router {
  const router = Router();

  router.get(
    '/search/semantic',
    asyncHandler(async (req, res) => {
      const parsed = SemanticSearchQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        throw parsed.error;
      }
      const response = await searchService.semanticSearch(parsed.data.q, parsed.data.limit);
      res.status(200).json(response);
    }),
  );

  return router;
}
