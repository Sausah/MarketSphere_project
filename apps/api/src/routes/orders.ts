import {
  CheckoutSchema,
  UpdateVendorOrderStatusSchema,
  ValidationError,
} from '@marketsphere/shared';
import { Router } from 'express';
import { asyncHandler } from '../lib/asyncHandler.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import type { OrderService } from '../services/order.service.js';

function requireParam(value: string | string[] | undefined, name: string): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new ValidationError(`Missing ${name} parameter`);
  }
  return value;
}

export function createOrderRouter(orderService: OrderService): Router {
  const router = Router();

  router.post(
    '/orders/checkout',
    authenticate,
    validateBody(CheckoutSchema),
    asyncHandler(async (req, res) => {
      const headerKey = req.header('idempotency-key');
      const result = await orderService.checkout(req.user!.id, headerKey, req.body);
      if (result.replayed) {
        res.setHeader('x-idempotent-replay', 'true');
      }
      res.status(result.replayed ? 200 : 201).json({ order: result.order });
    }),
  );

  router.get(
    '/orders',
    authenticate,
    asyncHandler(async (req, res) => {
      const orders = await orderService.listBuyerOrders(req.user!.id);
      res.status(200).json({ orders });
    }),
  );

  router.get(
    '/orders/:orderId',
    authenticate,
    asyncHandler(async (req, res) => {
      const orderId = requireParam(req.params.orderId, 'orderId');
      const order = await orderService.getOrderById(req.user!, orderId);
      res.status(200).json({ order });
    }),
  );

  router.get(
    '/seller/orders',
    authenticate,
    requireRole('SELLER'),
    asyncHandler(async (req, res) => {
      const vendorOrders = await orderService.listSellerOrders(req.user!.id);
      res.status(200).json({ vendorOrders });
    }),
  );

  router.patch(
    '/seller/orders/:vendorOrderId/status',
    authenticate,
    requireRole('SELLER', 'ADMIN'),
    validateBody(UpdateVendorOrderStatusSchema),
    asyncHandler(async (req, res) => {
      const vendorOrderId = requireParam(req.params.vendorOrderId, 'vendorOrderId');
      const vendorOrder = await orderService.updateVendorOrderStatus(
        req.user!,
        vendorOrderId,
        req.body.status,
      );
      res.status(200).json({ vendorOrder });
    }),
  );

  return router;
}
