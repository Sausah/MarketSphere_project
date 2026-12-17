import { z } from 'zod';

export const SELLER_STATUSES = ['PENDING', 'APPROVED', 'SUSPENDED'] as const;

export type SellerStatus = (typeof SELLER_STATUSES)[number];

export const OnboardSellerSchema = z.object({
  storeName: z.string().trim().min(2, 'Store name must be at least 2 characters').max(100),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(60)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be lowercase alphanumeric with hyphens'),
  description: z.string().trim().max(500).optional(),
});

export type OnboardSellerInput = z.infer<typeof OnboardSellerSchema>;

export const UpdateSellerSchema = z
  .object({
    storeName: z.string().trim().min(2).max(100).optional(),
    description: z.string().trim().max(500).optional(),
  })
  .refine((data) => data.storeName !== undefined || data.description !== undefined, {
    message: 'At least one field must be provided for update',
  });

export type UpdateSellerInput = z.infer<typeof UpdateSellerSchema>;

export const UpdateSellerStatusSchema = z.object({
  status: z.enum(['APPROVED', 'SUSPENDED']),
});

export type UpdateSellerStatusInput = z.infer<typeof UpdateSellerStatusSchema>;

export const SellerProfileSchema = z.object({
  id: z.string(),
  userId: z.string(),
  storeName: z.string(),
  slug: z.string(),
  description: z.string().nullable(),
  status: z.enum(SELLER_STATUSES),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type SellerProfile = z.infer<typeof SellerProfileSchema>;
