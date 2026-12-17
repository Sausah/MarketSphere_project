import { z } from 'zod';

export const DISPUTE_STATUSES = ['OPEN', 'UNDER_REVIEW', 'APPROVED_REFUND', 'REJECTED'] as const;

export type DisputeStatus = (typeof DISPUTE_STATUSES)[number];

export const DISPUTE_REASONS = [
  'DAMAGED_ITEM',
  'WRONG_ITEM',
  'NOT_DELIVERED',
  'QUALITY_ISSUE',
  'OTHER',
] as const;

export type DisputeReason = (typeof DISPUTE_REASONS)[number];

export const OpenDisputeSchema = z.object({
  vendorOrderId: z.string().min(1, 'Vendor order ID is required'),
  reason: z.enum(DISPUTE_REASONS),
  description: z.string().trim().min(10, 'Please describe the issue (min 10 chars)').max(1500),
});

export type OpenDisputeInput = z.infer<typeof OpenDisputeSchema>;

export const ResolveDisputeSchema = z.object({
  decision: z.enum(['APPROVED_REFUND', 'REJECTED']),
  resolutionNote: z.string().trim().min(4, 'Resolution note is required').max(500),
});

export type ResolveDisputeInput = z.infer<typeof ResolveDisputeSchema>;

export const DisputeSchema = z.object({
  id: z.string(),
  vendorOrderId: z.string(),
  orderId: z.string(),
  buyerId: z.string(),
  sellerId: z.string(),
  reason: z.enum(DISPUTE_REASONS),
  description: z.string(),
  status: z.enum(DISPUTE_STATUSES),
  refundAmountCents: z.number().int().nonnegative(),
  resolutionNote: z.string().nullable(),
  resolvedByUserId: z.string().nullable(),
  resolvedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type Dispute = z.infer<typeof DisputeSchema>;
