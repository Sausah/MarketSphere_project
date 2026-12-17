import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
  type CatalogQuery,
  type Category,
  type CreateCategoryInput,
  type CreateProductInput,
  type PaginatedCatalog,
  type ProductDetail,
  type ProductVariant,
  type UpdateProductInput,
} from '@marketsphere/shared';
import type { AppCache } from '../lib/cache.js';
import type {
  DbCategoryRecord,
  DbProductRecord,
  DbProductVariantRecord,
  MarketplaceDb,
} from '../lib/db.js';
import { assertSellerOwnership } from '../middleware/auth.js';
import type { AuthenticatedUser } from '../types/express.js';

function toCategory(record: DbCategoryRecord): Category {
  return {
    id: record.id,
    name: record.name,
    slug: record.slug,
    description: record.description,
    createdAt: record.createdAt.toISOString(),
  };
}

function toProductVariant(record: DbProductVariantRecord): ProductVariant {
  return {
    id: record.id,
    productId: record.productId,
    sku: record.sku,
    title: record.title,
    priceCents: record.priceCents,
    stock: record.stock,
    reservedStock: record.reservedStock,
    availableStock: Math.max(0, record.stock - record.reservedStock),
    version: record.version,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

function toProductDetail(record: DbProductRecord): ProductDetail {
  return {
    id: record.id,
    sellerId: record.sellerId,
    sellerStoreName: record.sellerStoreName,
    sellerSlug: record.sellerSlug,
    categoryId: record.categoryId,
    categoryName: record.categoryName,
    categorySlug: record.categorySlug,
    title: record.title,
    slug: record.slug,
    description: record.description,
    status: record.status,
    variants: record.variants.map(toProductVariant),
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

export class CatalogService {
  constructor(
    private readonly db: MarketplaceDb,
    private readonly cache?: AppCache,
  ) {}

  async createCategory(input: CreateCategoryInput): Promise<Category> {
    const existing = await this.db.findCategoryBySlug(input.slug);
    if (existing) {
      throw new ConflictError('Category slug already exists');
    }

    const created = await this.db.createCategory(input);
    await this.cache?.invalidatePrefix('catalog:');
    return toCategory(created);
  }

  async listCategories(): Promise<Category[]> {
    const cacheKey = 'catalog:categories';
    const cached = await this.cache?.get<Category[]>(cacheKey);
    if (cached) return cached;

    const categories = await this.db.listCategories();
    const mapped = categories.map(toCategory);
    await this.cache?.set(cacheKey, mapped, 60_000);
    return mapped;
  }

  async createProduct(actorUserId: string, input: CreateProductInput): Promise<ProductDetail> {
    const normalizedSkus = input.variants.map((v) => v.sku.trim().toUpperCase());
    if (new Set(normalizedSkus).size !== normalizedSkus.length) {
      throw new ValidationError('Duplicate SKUs in product variants payload');
    }

    return this.db
      .transaction(async (tx) => {
        const seller = await tx.findSellerByUserId(actorUserId);
        if (!seller) {
          throw new ForbiddenError('Seller profile is required before creating products');
        }
        if (seller.status !== 'APPROVED') {
          throw new ForbiddenError(
            `Seller account must be APPROVED to publish products (current: ${seller.status})`,
          );
        }

        const category = await tx.findCategoryById(input.categoryId);
        if (!category) {
          throw new NotFoundError('Category not found');
        }

        const existingSlug = await tx.findProductBySlug(input.slug);
        if (existingSlug) {
          throw new ConflictError('Product slug is already taken');
        }

        for (const sku of normalizedSkus) {
          const existingSku = await tx.findVariantBySku(sku);
          if (existingSku) {
            throw new ConflictError(`SKU "${sku}" is already in use`);
          }
        }

        const created = await tx.createProductWithVariants({
          sellerId: seller.id,
          categoryId: category.id,
          title: input.title,
          slug: input.slug,
          description: input.description,
          status: input.status,
          variants: input.variants.map((variant) => ({
            sku: variant.sku.trim().toUpperCase(),
            title: variant.title,
            priceCents: variant.priceCents,
            stock: variant.stock,
          })),
        });

        return toProductDetail(created);
      })
      .then(async (detail) => {
        await this.cache?.invalidatePrefix('catalog:');
        return detail;
      });
  }

  async listSellerProducts(actorUserId: string): Promise<ProductDetail[]> {
    const seller = await this.db.findSellerByUserId(actorUserId);
    if (!seller) {
      throw new NotFoundError('Seller profile not found');
    }
    const products = await this.db.listSellerProducts(seller.id);
    return products.map(toProductDetail);
  }

  async updateProduct(
    actor: AuthenticatedUser,
    productId: string,
    input: UpdateProductInput,
  ): Promise<ProductDetail> {
    const product = await this.db.findProductById(productId);
    if (!product) {
      throw new NotFoundError('Product not found');
    }

    assertSellerOwnership(actor, product.sellerUserId);

    if (input.categoryId !== undefined) {
      const category = await this.db.findCategoryById(input.categoryId);
      if (!category) {
        throw new NotFoundError('Category not found');
      }
    }

    const updated = await this.db.updateProduct(productId, input);
    await this.cache?.invalidatePrefix('catalog:');
    return toProductDetail(updated);
  }

  async adjustVariantStock(
    actor: AuthenticatedUser,
    productId: string,
    variantId: string,
    delta: number,
  ): Promise<ProductVariant> {
    const product = await this.db.findProductById(productId);
    if (!product) {
      throw new NotFoundError('Product not found');
    }

    assertSellerOwnership(actor, product.sellerUserId);

    const variant = product.variants.find((v) => v.id === variantId);
    if (!variant) {
      throw new NotFoundError('Variant not found for this product');
    }

    const updated = await this.db.adjustVariantStockAtomic(variantId, delta);
    if (!updated) {
      throw new ConflictError(
        'Cannot reduce stock below zero or currently reserved stock quantity',
      );
    }

    await this.cache?.invalidatePrefix('catalog:');
    return toProductVariant(updated);
  }

  async reserveVariantStock(variantId: string, quantity: number): Promise<ProductVariant> {
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new ValidationError('Reservation quantity must be a positive integer');
    }

    const existing = await this.db.findVariantById(variantId);
    if (!existing) {
      throw new NotFoundError('Product variant not found');
    }

    const reserved = await this.db.reserveVariantStockAtomic(variantId, quantity);
    if (!reserved) {
      throw new ConflictError('Insufficient available stock to reserve requested quantity');
    }

    return toProductVariant(reserved);
  }

  async listPublicCatalog(query: CatalogQuery): Promise<PaginatedCatalog> {
    const cacheKey = `catalog:list:${JSON.stringify(query)}`;
    const cached = await this.cache?.get<PaginatedCatalog>(cacheKey);
    if (cached) return cached;

    const result = await this.db.listPublicCatalog(query);
    const payload: PaginatedCatalog = {
      items: result.items.map(toProductDetail),
      total: result.total,
      page: query.page,
      limit: query.limit,
    };
    await this.cache?.set(cacheKey, payload, 30_000);
    return payload;
  }

  async getPublicProductBySlug(slug: string): Promise<ProductDetail> {
    const cacheKey = `catalog:product:${slug}`;
    const cached = await this.cache?.get<ProductDetail>(cacheKey);
    if (cached) return cached;

    const product = await this.db.findProductBySlug(slug);
    if (!product || product.status !== 'ACTIVE' || product.sellerStatus !== 'APPROVED') {
      throw new NotFoundError('Product not found');
    }
    const detail = toProductDetail(product);
    await this.cache?.set(cacheKey, detail, 30_000);
    return detail;
  }
}
