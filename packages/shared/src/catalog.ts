import { z } from 'zod';

export const PRODUCT_STATUSES = ['DRAFT', 'ACTIVE', 'ARCHIVED'] as const;

export type ProductStatus = (typeof PRODUCT_STATUSES)[number];

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const CreateCategorySchema = z.object({
  name: z.string().trim().min(2, 'Category name is required').max(80),
  slug: z.string().trim().min(2).max(80).regex(SLUG_REGEX, 'Invalid category slug'),
  description: z.string().trim().max(300).optional(),
});

export type CreateCategoryInput = z.infer<typeof CreateCategorySchema>;

export const CategorySchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  description: z.string().nullable(),
  createdAt: z.string(),
});

export type Category = z.infer<typeof CategorySchema>;

export const CreateVariantInputSchema = z.object({
  sku: z
    .string()
    .trim()
    .min(2)
    .max(64)
    .regex(/^[A-Z0-9_-]+$/i, 'SKU may only contain letters, numbers, hyphens, and underscores'),
  title: z.string().trim().min(1, 'Variant title is required').max(100),
  priceCents: z.number().int().positive('Price must be greater than 0 cents'),
  stock: z.number().int().min(0, 'Stock cannot be negative'),
});

export type CreateVariantInput = z.infer<typeof CreateVariantInputSchema>;

export const CreateProductSchema = z.object({
  title: z.string().trim().min(2, 'Product title is required').max(160),
  slug: z.string().trim().min(2).max(160).regex(SLUG_REGEX, 'Invalid product slug'),
  description: z.string().trim().max(2000).optional(),
  categoryId: z.string().min(1, 'Category is required'),
  status: z.enum(['DRAFT', 'ACTIVE']).default('DRAFT'),
  variants: z.array(CreateVariantInputSchema).min(1, 'At least one product variant is required'),
});

export type CreateProductInput = z.infer<typeof CreateProductSchema>;

export const UpdateProductSchema = z
  .object({
    title: z.string().trim().min(2).max(160).optional(),
    description: z.string().trim().max(2000).optional(),
    categoryId: z.string().min(1).optional(),
    status: z.enum(PRODUCT_STATUSES).optional(),
  })
  .refine(
    (data) =>
      data.title !== undefined ||
      data.description !== undefined ||
      data.categoryId !== undefined ||
      data.status !== undefined,
    { message: 'At least one field must be provided' },
  );

export type UpdateProductInput = z.infer<typeof UpdateProductSchema>;

export const AdjustStockSchema = z.object({
  delta: z
    .number()
    .int()
    .refine((val) => val !== 0, 'Stock adjustment delta must be non-zero'),
});

export type AdjustStockInput = z.infer<typeof AdjustStockSchema>;

export const CatalogQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  categorySlug: z.string().trim().max(80).optional(),
  minPriceCents: z.coerce.number().int().nonnegative().optional(),
  maxPriceCents: z.coerce.number().int().positive().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export type CatalogQuery = z.infer<typeof CatalogQuerySchema>;

export const ProductVariantSchema = z.object({
  id: z.string(),
  productId: z.string(),
  sku: z.string(),
  title: z.string(),
  priceCents: z.number().int(),
  stock: z.number().int(),
  reservedStock: z.number().int(),
  availableStock: z.number().int(),
  version: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type ProductVariant = z.infer<typeof ProductVariantSchema>;

export const ProductDetailSchema = z.object({
  id: z.string(),
  sellerId: z.string(),
  sellerStoreName: z.string(),
  sellerSlug: z.string(),
  categoryId: z.string(),
  categoryName: z.string(),
  categorySlug: z.string(),
  title: z.string(),
  slug: z.string(),
  description: z.string().nullable(),
  status: z.enum(PRODUCT_STATUSES),
  variants: z.array(ProductVariantSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type ProductDetail = z.infer<typeof ProductDetailSchema>;

export const PaginatedCatalogSchema = z.object({
  items: z.array(ProductDetailSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  limit: z.number().int().positive(),
});

export type PaginatedCatalog = z.infer<typeof PaginatedCatalogSchema>;
