import crypto from 'node:crypto';
import {
  CreatePaymentIntentSchema,
  ForbiddenError,
  PAYOUT_STATUSES,
  PaymentWebhookEventSchema,
  ValidationError,
  type PayoutStatus,
} from '@marketsphere/shared';
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { asyncHandler } from '../lib/asyncHandler.js';
import { signWebhookPayload } from '../lib/webhookSignature.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import type { PaymentService } from '../services/payment.service.js';

const SandboxSimulateSchema = z.object({
  outcome: z.enum(['succeeded', 'failed']).default('succeeded'),
});

function requireParam(value: string | string[] | undefined, name: string): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new ValidationError(`Missing ${name} parameter`);
  }
  return value;
}

export function createPaymentRouter(paymentService: PaymentService): Router {
  const router = Router();

  router.post(
    '/payments/intents',
    authenticate,
    validateBody(CreatePaymentIntentSchema),
    asyncHandler(async (req, res) => {
      const result = await paymentService.createPaymentIntent(req.user!, req.body.orderId);
      res.status(result.created ? 201 : 200).json({ paymentIntent: result.paymentIntent });
    }),
  );

  router.get(
    '/payments/orders/:orderId',
    authenticate,
    asyncHandler(async (req, res) => {
      const orderId = requireParam(req.params.orderId, 'orderId');
      const paymentIntent = await paymentService.getPaymentIntentForOrder(req.user!, orderId);
      res.status(200).json({ paymentIntent });
    }),
  );

  router.post(
    '/webhooks/payments',
    validateBody(PaymentWebhookEventSchema),
    asyncHandler(async (req, res) => {
      const rawBody = req.rawBody ?? JSON.stringify(req.body);
      const signature = req.header('x-marketsphere-signature');
      const result = await paymentService.handlePaymentWebhook(rawBody, signature, req.body);
      if (result.replayed) {
        res.setHeader('x-idempotent-replay', 'true');
      }
      res.status(200).json({
        received: true,
        replayed: result.replayed,
        paymentIntent: result.paymentIntent,
      });
    }),
  );

  router.post(
    '/sandbox/payments/:paymentIntentId/simulate',
    authenticate,
    validateBody(SandboxSimulateSchema),
    asyncHandler(async (req, res) => {
      if (env.NODE_ENV === 'production') {
        throw new ForbiddenError('Sandbox simulation endpoint is disabled in production');
      }

      const paymentIntentId = requireParam(req.params.paymentIntentId, 'paymentIntentId');
      const event = {
        eventId: `evt_sandbox_${crypto.randomUUID()}`,
        type:
          req.body.outcome === 'failed'
            ? ('payment.failed' as const)
            : ('payment.succeeded' as const),
        data: { paymentIntentId },
      };
      const rawBody = JSON.stringify(event);
      const signature = signWebhookPayload(rawBody, env.WEBHOOK_SIGNING_SECRET);
      const result = await paymentService.handlePaymentWebhook(rawBody, signature, event);
      res.status(200).json({ paymentIntent: result.paymentIntent });
    }),
  );

  router.get(
    '/seller/payouts',
    authenticate,
    requireRole('SELLER'),
    asyncHandler(async (req, res) => {
      const payouts = await paymentService.listSellerPayouts(req.user!.id);
      res.status(200).json({ payouts });
    }),
  );

  router.get(
    '/admin/payouts',
    authenticate,
    requireRole('ADMIN'),
    asyncHandler(async (req, res) => {
      const statusParam = req.query.status;
      let status: PayoutStatus | undefined;
      if (typeof statusParam === 'string' && statusParam.length > 0) {
        if (!PAYOUT_STATUSES.includes(statusParam as PayoutStatus)) {
          throw new ValidationError('Invalid payout status filter');
        }
        status = statusParam as PayoutStatus;
      }
      const payouts = await paymentService.listAdminPayouts(status);
      res.status(200).json({ payouts });
    }),
  );

  router.patch(
    '/admin/payouts/:payoutId/settle',
    authenticate,
    requireRole('ADMIN'),
    asyncHandler(async (req, res) => {
      const payoutId = requireParam(req.params.payoutId, 'payoutId');
      const payout = await paymentService.settlePayout(payoutId, req.user!.id);
      res.status(200).json({ payout });
    }),
  );

  return router;
}
