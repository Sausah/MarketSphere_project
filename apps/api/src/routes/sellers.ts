import {
  OnboardSellerSchema,
  SELLER_STATUSES,
  UpdateSellerSchema,
  UpdateSellerStatusSchema,
  ValidationError,
  type SellerStatus,
} from '@marketsphere/shared';
import { Router } from 'express';
import { asyncHandler } from '../lib/asyncHandler.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import type { SellerService } from '../services/seller.service.js';

export function createSellerRouter(sellerService: SellerService): Router {
  const router = Router();

  router.post(
    '/sellers/onboard',
    authenticate,
    requireRole('BUYER', 'SELLER'),
    validateBody(OnboardSellerSchema),
    asyncHandler(async (req, res) => {
      const seller = await sellerService.onboardSeller(req.user!.id, req.body);
      res.status(201).json({ seller });
    }),
  );

  router.get(
    '/sellers/me',
    authenticate,
    requireRole('SELLER', 'ADMIN'),
    asyncHandler(async (req, res) => {
      const seller = await sellerService.getMySellerProfile(req.user!.id);
      res.status(200).json({ seller });
    }),
  );

  router.patch(
    '/sellers/me',
    authenticate,
    requireRole('SELLER'),
    validateBody(UpdateSellerSchema),
    asyncHandler(async (req, res) => {
      const seller = await sellerService.updateSellerProfile(req.user!, req.user!.id, req.body);
      res.status(200).json({ seller });
    }),
  );

  router.get(
    '/admin/sellers',
    authenticate,
    requireRole('ADMIN'),
    asyncHandler(async (req, res) => {
      const statusParam = req.query.status;
      let status: SellerStatus | undefined;
      if (typeof statusParam === 'string' && statusParam.length > 0) {
        if (!SELLER_STATUSES.includes(statusParam as SellerStatus)) {
          throw new ValidationError('Invalid seller status filter');
        }
        status = statusParam as SellerStatus;
      }

      const sellers = await sellerService.listSellers(status);
      res.status(200).json({ sellers });
    }),
  );

  router.patch(
    '/admin/sellers/:sellerId/status',
    authenticate,
    requireRole('ADMIN'),
    validateBody(UpdateSellerStatusSchema),
    asyncHandler(async (req, res) => {
      const sellerId = req.params.sellerId;
      if (typeof sellerId !== 'string' || sellerId.length === 0) {
        throw new ValidationError('Missing sellerId parameter');
      }
      const seller = await sellerService.updateSellerStatus(
        sellerId,
        req.body.status,
        req.user!.id,
      );
      res.status(200).json({ seller });
    }),
  );

  return router;
}
