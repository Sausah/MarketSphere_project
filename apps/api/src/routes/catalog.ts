import {
  AdjustStockSchema,
  CatalogQuerySchema,
  CreateCategorySchema,
  CreateProductSchema,
  UpdateProductSchema,
  ValidationError,
} from '@marketsphere/shared';
import { Router } from 'express';
import { asyncHandler } from '../lib/asyncHandler.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import type { CatalogService } from '../services/catalog.service.js';

function requireParam(value: string | string[] | undefined, name: string): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new ValidationError(`Missing ${name} parameter`);
  }
  return value;
}

export function createCatalogRouter(catalogService: CatalogService): Router {
  const router = Router();

  router.get(
    '/categories',
    asyncHandler(async (_req, res) => {
      const categories = await catalogService.listCategories();
      res.status(200).json({ categories });
    }),
  );

  router.post(
    '/admin/categories',
    authenticate,
    requireRole('ADMIN'),
    validateBody(CreateCategorySchema),
    asyncHandler(async (req, res) => {
      const category = await catalogService.createCategory(req.body);
      res.status(201).json({ category });
    }),
  );

  router.get(
    '/catalog',
    asyncHandler(async (req, res) => {
      const parsed = CatalogQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        throw parsed.error;
      }
      const catalog = await catalogService.listPublicCatalog(parsed.data);
      res.status(200).json(catalog);
    }),
  );

  router.get(
    '/catalog/:slug',
    asyncHandler(async (req, res) => {
      const slug = requireParam(req.params.slug, 'slug');
      const product = await catalogService.getPublicProductBySlug(slug);
      res.status(200).json({ product });
    }),
  );

  router.get(
    '/seller/products',
    authenticate,
    requireRole('SELLER'),
    asyncHandler(async (req, res) => {
      const products = await catalogService.listSellerProducts(req.user!.id);
      res.status(200).json({ products });
    }),
  );

  router.post(
    '/seller/products',
    authenticate,
    requireRole('SELLER'),
    validateBody(CreateProductSchema),
    asyncHandler(async (req, res) => {
      const product = await catalogService.createProduct(req.user!.id, req.body);
      res.status(201).json({ product });
    }),
  );

  router.patch(
    '/seller/products/:productId',
    authenticate,
    requireRole('SELLER', 'ADMIN'),
    validateBody(UpdateProductSchema),
    asyncHandler(async (req, res) => {
      const productId = requireParam(req.params.productId, 'productId');
      const product = await catalogService.updateProduct(req.user!, productId, req.body);
      res.status(200).json({ product });
    }),
  );

  router.patch(
    '/seller/products/:productId/variants/:variantId/stock',
    authenticate,
    requireRole('SELLER', 'ADMIN'),
    validateBody(AdjustStockSchema),
    asyncHandler(async (req, res) => {
      const productId = requireParam(req.params.productId, 'productId');
      const variantId = requireParam(req.params.variantId, 'variantId');
      const variant = await catalogService.adjustVariantStock(
        req.user!,
        productId,
        variantId,
        req.body.delta,
      );
      res.status(200).json({ variant });
    }),
  );

  return router;
}
