import { z } from 'zod';

export const PAYMENT_STATUSES = [
  'REQUIRES_PAYMENT',
  'PROCESSING',
  'SUCCEEDED',
  'FAILED',
  'REFUNDED',
] as const;

export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const PAYOUT_STATUSES = ['PENDING', 'PAID'] as const;

export type PayoutStatus = (typeof PAYOUT_STATUSES)[number];

export const WEBHOOK_EVENT_TYPES = [
  'payment.succeeded',
  'payment.failed',
  'payment.refunded',
] as const;

export type WebhookEventType = (typeof WEBHOOK_EVENT_TYPES)[number];

export const CreatePaymentIntentSchema = z.object({
  orderId: z.string().min(1, 'Order ID is required'),
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
});

export type CreatePaymentIntentInput = z.infer<typeof CreatePaymentIntentSchema>;

export const PaymentWebhookEventSchema = z.object({
  eventId: z.string().min(1, 'Webhook eventId is required'),
  type: z.enum(WEBHOOK_EVENT_TYPES),
  data: z.object({
    paymentIntentId: z.string().min(1, 'paymentIntentId is required'),
    providerRef: z.string().optional(),
    failureReason: z.string().max(300).optional(),
  }),
});

export type PaymentWebhookEvent = z.infer<typeof PaymentWebhookEventSchema>;

export const PaymentIntentSchema = z.object({
  id: z.string(),
  orderId: z.string(),
  buyerId: z.string(),
  amountCents: z.number().int().positive(),
  currency: z.string(),
  provider: z.string(),
  providerRef: z.string(),
  status: z.enum(PAYMENT_STATUSES),
  failureReason: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type PaymentIntent = z.infer<typeof PaymentIntentSchema>;

export const SellerPayoutSchema = z.object({
  id: z.string(),
  vendorOrderId: z.string(),
  sellerId: z.string(),
  sellerStoreName: z.string(),
  grossCents: z.number().int().nonnegative(),
  platformFeeCents: z.number().int().nonnegative(),
  netCents: z.number().int().nonnegative(),
  status: z.enum(PAYOUT_STATUSES),
  paidAt: z.string().nullable(),
  createdAt: z.string(),
});

export type SellerPayout = z.infer<typeof SellerPayoutSchema>;
