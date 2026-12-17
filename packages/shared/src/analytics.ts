import { z } from 'zod';

export const LowStockVariantSchema = z.object({
  variantId: z.string(),
  productId: z.string(),
  productTitle: z.string(),
  sku: z.string(),
  availableStock: z.number().int(),
});

export type LowStockVariant = z.infer<typeof LowStockVariantSchema>;

export const SellerAnalyticsSchema = z.object({
  sellerId: z.string(),
  storeName: z.string(),
  totalProducts: z.number().int().nonnegative(),
  activeProducts: z.number().int().nonnegative(),
  totalVendorOrders: z.number().int().nonnegative(),
  deliveredOrders: z.number().int().nonnegative(),
  grossRevenueCents: z.number().int().nonnegative(),
  netPayoutCents: z.number().int().nonnegative(),
  pendingPayoutCents: z.number().int().nonnegative(),
  totalReviews: z.number().int().nonnegative(),
  averageRating: z.number().nonnegative(),
  lowStockVariants: z.array(LowStockVariantSchema),
});

export type SellerAnalytics = z.infer<typeof SellerAnalyticsSchema>;

export const AdminAnalyticsSchema = z.object({
  totalUsers: z.number().int().nonnegative(),
  sellers: z.object({
    pending: z.number().int().nonnegative(),
    approved: z.number().int().nonnegative(),
    suspended: z.number().int().nonnegative(),
  }),
  totalActiveProducts: z.number().int().nonnegative(),
  totalOrders: z.number().int().nonnegative(),
  gmvCents: z.number().int().nonnegative(),
  platformFeeRevenueCents: z.number().int().nonnegative(),
  pendingAiProposals: z.number().int().nonnegative(),
});

export type AdminAnalytics = z.infer<typeof AdminAnalyticsSchema>;

export const AuditLogSchema = z.object({
  id: z.string(),
  actorUserId: z.string(),
  action: z.string(),
  entityType: z.string(),
  entityId: z.string(),
  metadata: z.record(z.unknown()),
  createdAt: z.string(),
});

export type AuditLogEntry = z.infer<typeof AuditLogSchema>;
