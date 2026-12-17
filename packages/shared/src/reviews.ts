import { z } from 'zod';

export const REVIEW_STATUSES = ['PUBLISHED', 'HIDDEN'] as const;

export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const CreateReviewSchema = z.object({
  rating: z.number().int().min(1, 'Rating must be between 1 and 5').max(5),
  title: z.string().trim().min(2, 'Title is required').max(120),
  comment: z.string().trim().min(5, 'Comment must be at least 5 characters').max(1500),
});

export type CreateReviewInput = z.infer<typeof CreateReviewSchema>;

export const UpdateReviewSchema = z
  .object({
    rating: z.number().int().min(1).max(5).optional(),
    title: z.string().trim().min(2).max(120).optional(),
    comment: z.string().trim().min(5).max(1500).optional(),
  })
  .refine(
    (data) => data.rating !== undefined || data.title !== undefined || data.comment !== undefined,
    { message: 'At least one field must be provided' },
  );

export type UpdateReviewInput = z.infer<typeof UpdateReviewSchema>;

export const ModerateReviewSchema = z.object({
  status: z.enum(REVIEW_STATUSES),
});

export type ModerateReviewInput = z.infer<typeof ModerateReviewSchema>;

export const ProductReviewSchema = z.object({
  id: z.string(),
  productId: z.string(),
  buyerId: z.string(),
  buyerName: z.string(),
  rating: z.number().int(),
  title: z.string(),
  comment: z.string(),
  verifiedPurchase: z.boolean(),
  status: z.enum(REVIEW_STATUSES),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type ProductReview = z.infer<typeof ProductReviewSchema>;

export const RatingSummarySchema = z.object({
  averageRating: z.number().nonnegative(),
  totalReviews: z.number().int().nonnegative(),
  breakdown: z.object({
    '1': z.number().int().nonnegative(),
    '2': z.number().int().nonnegative(),
    '3': z.number().int().nonnegative(),
    '4': z.number().int().nonnegative(),
    '5': z.number().int().nonnegative(),
  }),
});

export type RatingSummary = z.infer<typeof RatingSummarySchema>;

export const ProductReviewsResponseSchema = z.object({
  reviews: z.array(ProductReviewSchema),
  summary: RatingSummarySchema,
});

export type ProductReviewsResponse = z.infer<typeof ProductReviewsResponseSchema>;
