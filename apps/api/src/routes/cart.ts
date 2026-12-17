import { AddCartItemSchema, UpdateCartItemSchema, ValidationError } from '@marketsphere/shared';
import { Router } from 'express';
import { asyncHandler } from '../lib/asyncHandler.js';
import { authenticate } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import type { CartService } from '../services/cart.service.js';

export function createCartRouter(cartService: CartService): Router {
  const router = Router();

  router.get(
    '/cart',
    authenticate,
    asyncHandler(async (req, res) => {
      const cart = await cartService.getCart(req.user!.id);
      res.status(200).json({ cart });
    }),
  );

  router.post(
    '/cart/items',
    authenticate,
    validateBody(AddCartItemSchema),
    asyncHandler(async (req, res) => {
      const cart = await cartService.addItem(req.user!.id, req.body);
      res.status(200).json({ cart });
    }),
  );

  router.patch(
    '/cart/items/:itemId',
    authenticate,
    validateBody(UpdateCartItemSchema),
    asyncHandler(async (req, res) => {
      const itemId = req.params.itemId;
      if (typeof itemId !== 'string' || itemId.length === 0) {
        throw new ValidationError('Missing itemId parameter');
      }
      const cart = await cartService.updateItem(req.user!.id, itemId, req.body.quantity);
      res.status(200).json({ cart });
    }),
  );

  router.delete(
    '/cart/items/:itemId',
    authenticate,
    asyncHandler(async (req, res) => {
      const itemId = req.params.itemId;
      if (typeof itemId !== 'string' || itemId.length === 0) {
        throw new ValidationError('Missing itemId parameter');
      }
      const cart = await cartService.removeItem(req.user!.id, itemId);
      res.status(200).json({ cart });
    }),
  );

  return router;
}
