import {
  CreateReviewSchema,
  ModerateReviewSchema,
  UpdateReviewSchema,
  ValidationError,
} from '@marketsphere/shared';
import { Router } from 'express';
import { asyncHandler } from '../lib/asyncHandler.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import type { ReviewService } from '../services/review.service.js';

function requireParam(value: string | string[] | undefined, name: string): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new ValidationError(`Missing ${name} parameter`);
  }
  return value;
}

export function createReviewRouter(reviewService: ReviewService): Router {
  const router = Router();

  router.get(
    '/catalog/:slug/reviews',
    asyncHandler(async (req, res) => {
      const slug = requireParam(req.params.slug, 'slug');
      const data = await reviewService.getPublicProductReviewsBySlug(slug);
      res.status(200).json(data);
    }),
  );

  router.post(
    '/products/:productId/reviews',
    authenticate,
    validateBody(CreateReviewSchema),
    asyncHandler(async (req, res) => {
      const productId = requireParam(req.params.productId, 'productId');
      const review = await reviewService.createReview(req.user!.id, productId, req.body);
      res.status(201).json({ review });
    }),
  );

  router.patch(
    '/reviews/:reviewId',
    authenticate,
    validateBody(UpdateReviewSchema),
    asyncHandler(async (req, res) => {
      const reviewId = requireParam(req.params.reviewId, 'reviewId');
      const review = await reviewService.updateReview(req.user!, reviewId, req.body);
      res.status(200).json({ review });
    }),
  );

  router.delete(
    '/reviews/:reviewId',
    authenticate,
    asyncHandler(async (req, res) => {
      const reviewId = requireParam(req.params.reviewId, 'reviewId');
      await reviewService.deleteReview(req.user!, reviewId);
      res.status(204).send();
    }),
  );

  router.patch(
    '/admin/reviews/:reviewId/status',
    authenticate,
    requireRole('ADMIN'),
    validateBody(ModerateReviewSchema),
    asyncHandler(async (req, res) => {
      const reviewId = requireParam(req.params.reviewId, 'reviewId');
      const review = await reviewService.moderateReview(reviewId, req.body.status, req.user!.id);
      res.status(200).json({ review });
    }),
  );

  return router;
}
