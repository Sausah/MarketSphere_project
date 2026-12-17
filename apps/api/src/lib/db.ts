import { prisma, type Prisma, type PrismaClient } from '@marketsphere/db';
import type {
  AdminAnalytics,
  AiProposalStatus,
  CatalogQuery,
  DisputeReason,
  DisputeStatus,
  OrderStatus,
  PaymentStatus,
  PayoutStatus,
  ProductStatus,
  ReviewStatus,
  SellerAnalytics,
  SellerStatus,
  ShippingAddress,
  UserRole,
  VendorOrderStatus,
} from '@marketsphere/shared';

export interface DbUserRecord {
  id: string;
  email: string;
  passwordHash: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface DbRefreshTokenRecord {
  id: string;
  tokenHash: string;
  userId: string;
  expiresAt: Date;
  revokedAt: Date | null;
  replacedByTokenId: string | null;
  createdAt: Date;
}

export interface DbSellerProfileRecord {
  id: string;
  userId: string;
  storeName: string;
  slug: string;
  description: string | null;
  status: SellerStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface DbCategoryRecord {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface DbProductVariantRecord {
  id: string;
  productId: string;
  sku: string;
  title: string;
  priceCents: number;
  stock: number;
  reservedStock: number;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface DbProductRecord {
  id: string;
  sellerId: string;
  sellerUserId: string;
  sellerStoreName: string;
  sellerSlug: string;
  sellerStatus: SellerStatus;
  categoryId: string;
  categoryName: string;
  categorySlug: string;
  title: string;
  slug: string;
  description: string | null;
  status: ProductStatus;
  variants: DbProductVariantRecord[];
  createdAt: Date;
  updatedAt: Date;
}

export interface DbVariantContext {
  variant: DbProductVariantRecord;
  productId: string;
  productTitle: string;
  productSlug: string;
  productStatus: ProductStatus;
  sellerId: string;
  sellerStoreName: string;
  sellerStatus: SellerStatus;
}

export interface DbCartItemRecord {
  id: string;
  cartId: string;
  variantId: string;
  quantity: number;
  context: DbVariantContext;
}

export interface DbCartRecord {
  id: string;
  userId: string;
  items: DbCartItemRecord[];
}

export interface DbOrderItemRecord {
  id: string;
  vendorOrderId: string;
  variantId: string;
  sku: string;
  productTitle: string;
  variantTitle: string;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
}

export interface DbVendorOrderRecord {
  id: string;
  orderId: string;
  sellerId: string;
  sellerStoreName: string;
  status: VendorOrderStatus;
  subtotalCents: number;
  items: DbOrderItemRecord[];
  createdAt: Date;
  updatedAt: Date;
}

export interface DbOrderRecord {
  id: string;
  buyerId: string;
  status: OrderStatus;
  totalCents: number;
  shippingAddress: ShippingAddress;
  vendorOrders: DbVendorOrderRecord[];
  createdAt: Date;
  updatedAt: Date;
}

export interface DbIdempotencyRecord {
  id: string;
  userId: string;
  scope: string;
  key: string;
  requestHash: string;
  statusCode: number;
  responseBody: unknown;
  createdAt: Date;
}

export interface DbPaymentIntentRecord {
  id: string;
  orderId: string;
  buyerId: string;
  amountCents: number;
  currency: string;
  provider: string;
  providerRef: string;
  status: PaymentStatus;
  failureReason: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface DbWebhookEventRecord {
  id: string;
  provider: string;
  eventId: string;
  eventType: string;
  payload: unknown;
  processedAt: Date;
}

export interface DbReviewRecord {
  id: string;
  productId: string;
  buyerId: string;
  buyerName: string;
  rating: number;
  title: string;
  comment: string;
  verifiedPurchase: boolean;
  status: ReviewStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface DbSellerPayoutRecord {
  id: string;
  vendorOrderId: string;
  sellerId: string;
  sellerStoreName: string;
  grossCents: number;
  platformFeeCents: number;
  netCents: number;
  status: PayoutStatus;
  paidAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface DbAiProposalRecord {
  id: string;
  requestedByUserId: string;
  threadId: string;
  prompt: string;
  intent: string;
  actionType: string;
  targetId: string | null;
  rationale: string;
  parameters: Record<string, unknown>;
  status: AiProposalStatus;
  reviewedByUserId: string | null;
  reviewNote: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface DbAuditLogRecord {
  id: string;
  actorUserId: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata: Record<string, unknown>;
  createdAt: Date;
}

export interface DbDisputeRecord {
  id: string;
  vendorOrderId: string;
  orderId: string;
  buyerId: string;
  sellerId: string;
  reason: DisputeReason;
  description: string;
  status: DisputeStatus;
  refundAmountCents: number;
  resolutionNote: string | null;
  resolvedByUserId: string | null;
  resolvedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface DbTxClient {
  findUserByEmail(email: string): Promise<DbUserRecord | null>;
  findUserById(id: string): Promise<DbUserRecord | null>;
  createUser(data: {
    email: string;
    passwordHash: string;
    fullName: string;
    role: UserRole;
  }): Promise<DbUserRecord>;
  updateUserRole(userId: string, role: UserRole): Promise<DbUserRecord>;

  createRefreshToken(data: {
    tokenHash: string;
    userId: string;
    expiresAt: Date;
  }): Promise<DbRefreshTokenRecord>;
  findRefreshTokenByHash(tokenHash: string): Promise<DbRefreshTokenRecord | null>;
  revokeRefreshToken(id: string, replacedByTokenId?: string): Promise<void>;
  revokeAllUserRefreshTokens(userId: string): Promise<void>;

  findSellerByUserId(userId: string): Promise<DbSellerProfileRecord | null>;
  findSellerById(id: string): Promise<DbSellerProfileRecord | null>;
  findSellerBySlug(slug: string): Promise<DbSellerProfileRecord | null>;
  createSellerProfile(data: {
    userId: string;
    storeName: string;
    slug: string;
    description?: string;
  }): Promise<DbSellerProfileRecord>;
  updateSellerProfile(
    userId: string,
    data: { storeName?: string; description?: string },
  ): Promise<DbSellerProfileRecord>;
  listSellerProfiles(status?: SellerStatus): Promise<DbSellerProfileRecord[]>;
  updateSellerStatus(id: string, status: SellerStatus): Promise<DbSellerProfileRecord>;

  findCategoryById(id: string): Promise<DbCategoryRecord | null>;
  findCategoryBySlug(slug: string): Promise<DbCategoryRecord | null>;
  createCategory(data: {
    name: string;
    slug: string;
    description?: string;
  }): Promise<DbCategoryRecord>;
  listCategories(): Promise<DbCategoryRecord[]>;

  findProductById(id: string): Promise<DbProductRecord | null>;
  findProductBySlug(slug: string): Promise<DbProductRecord | null>;
  findVariantBySku(sku: string): Promise<DbProductVariantRecord | null>;
  findVariantById(id: string): Promise<DbProductVariantRecord | null>;
  findVariantContext(variantId: string): Promise<DbVariantContext | null>;
  createProductWithVariants(data: {
    sellerId: string;
    categoryId: string;
    title: string;
    slug: string;
    description?: string;
    status: Extract<ProductStatus, 'DRAFT' | 'ACTIVE'>;
    variants: Array<{ sku: string; title: string; priceCents: number; stock: number }>;
  }): Promise<DbProductRecord>;
  updateProduct(
    id: string,
    data: { title?: string; description?: string; categoryId?: string; status?: ProductStatus },
  ): Promise<DbProductRecord>;
  listSellerProducts(sellerId: string): Promise<DbProductRecord[]>;
  listPublicCatalog(query: CatalogQuery): Promise<{ items: DbProductRecord[]; total: number }>;
  adjustVariantStockAtomic(
    variantId: string,
    delta: number,
  ): Promise<DbProductVariantRecord | null>;
  reserveVariantStockAtomic(
    variantId: string,
    quantity: number,
  ): Promise<DbProductVariantRecord | null>;

  getOrCreateCart(userId: string): Promise<DbCartRecord>;
  upsertCartItem(cartId: string, variantId: string, quantity: number): Promise<void>;
  updateCartItemQuantity(cartId: string, itemId: string, quantity: number): Promise<boolean>;
  removeCartItem(cartId: string, itemId: string): Promise<boolean>;
  clearCart(cartId: string): Promise<void>;

  findIdempotencyRecord(
    userId: string,
    scope: string,
    key: string,
  ): Promise<DbIdempotencyRecord | null>;
  saveIdempotencyRecord(data: {
    userId: string;
    scope: string;
    key: string;
    requestHash: string;
    statusCode: number;
    responseBody: unknown;
  }): Promise<DbIdempotencyRecord>;

  createOrderWithSplits(data: {
    buyerId: string;
    totalCents: number;
    shippingAddress: ShippingAddress;
    vendorSplits: Array<{
      sellerId: string;
      subtotalCents: number;
      items: Array<{
        variantId: string;
        sku: string;
        productTitle: string;
        variantTitle: string;
        unitPriceCents: number;
        quantity: number;
        lineTotalCents: number;
      }>;
    }>;
  }): Promise<DbOrderRecord>;
  listBuyerOrders(buyerId: string): Promise<DbOrderRecord[]>;
  findOrderById(orderId: string): Promise<DbOrderRecord | null>;
  listSellerVendorOrders(sellerId: string): Promise<DbVendorOrderRecord[]>;
  findVendorOrderById(vendorOrderId: string): Promise<DbVendorOrderRecord | null>;
  updateVendorOrderStatus(
    vendorOrderId: string,
    status: VendorOrderStatus,
  ): Promise<DbVendorOrderRecord>;

  commitVariantStockAtomic(
    variantId: string,
    quantity: number,
  ): Promise<DbProductVariantRecord | null>;
  releaseVariantStockAtomic(
    variantId: string,
    quantity: number,
  ): Promise<DbProductVariantRecord | null>;
  cancelOrderAndVendorOrders(orderId: string): Promise<void>;

  findPaymentIntentByOrderId(orderId: string): Promise<DbPaymentIntentRecord | null>;
  findPaymentIntentById(id: string): Promise<DbPaymentIntentRecord | null>;
  createPaymentIntent(data: {
    orderId: string;
    buyerId: string;
    amountCents: number;
    provider: string;
    providerRef: string;
  }): Promise<DbPaymentIntentRecord>;
  updatePaymentIntentStatus(
    id: string,
    status: PaymentStatus,
    failureReason?: string,
  ): Promise<DbPaymentIntentRecord>;

  findWebhookEvent(provider: string, eventId: string): Promise<DbWebhookEventRecord | null>;
  createWebhookEvent(data: {
    provider: string;
    eventId: string;
    eventType: string;
    payload: unknown;
  }): Promise<DbWebhookEventRecord>;

  createSellerPayout(data: {
    vendorOrderId: string;
    sellerId: string;
    grossCents: number;
    platformFeeCents: number;
    netCents: number;
  }): Promise<DbSellerPayoutRecord>;
  listSellerPayouts(sellerId: string): Promise<DbSellerPayoutRecord[]>;
  listAllPayouts(status?: PayoutStatus): Promise<DbSellerPayoutRecord[]>;
  findSellerPayoutById(id: string): Promise<DbSellerPayoutRecord | null>;
  markSellerPayoutPaid(id: string): Promise<DbSellerPayoutRecord>;

  hasBuyerPurchasedProduct(buyerId: string, productId: string): Promise<boolean>;
  createReview(data: {
    productId: string;
    buyerId: string;
    rating: number;
    title: string;
    comment: string;
    verifiedPurchase: boolean;
  }): Promise<DbReviewRecord>;
  findReviewById(id: string): Promise<DbReviewRecord | null>;
  findReviewByProductAndBuyer(productId: string, buyerId: string): Promise<DbReviewRecord | null>;
  updateReview(
    id: string,
    data: { rating?: number; title?: string; comment?: string },
  ): Promise<DbReviewRecord>;
  deleteReview(id: string): Promise<void>;
  listProductReviews(productId: string, includeHidden?: boolean): Promise<DbReviewRecord[]>;
  moderateReviewStatus(id: string, status: ReviewStatus): Promise<DbReviewRecord>;

  createAiProposal(data: {
    requestedByUserId: string;
    threadId: string;
    prompt: string;
    intent: string;
    actionType: string;
    targetId: string | null;
    rationale: string;
    parameters: Record<string, unknown>;
  }): Promise<DbAiProposalRecord>;
  findAiProposalById(id: string): Promise<DbAiProposalRecord | null>;
  listAiProposals(requestedByUserId?: string): Promise<DbAiProposalRecord[]>;
  decideAiProposal(
    id: string,
    data: {
      status: Extract<AiProposalStatus, 'APPROVED' | 'REJECTED'>;
      reviewedByUserId: string;
      reviewNote?: string;
    },
  ): Promise<DbAiProposalRecord>;

  createAuditLog(data: {
    actorUserId: string;
    action: string;
    entityType: string;
    entityId: string;
    metadata: Record<string, unknown>;
  }): Promise<DbAuditLogRecord>;
  listAuditLogs(limit?: number): Promise<DbAuditLogRecord[]>;
  getSellerAnalytics(sellerId: string): Promise<SellerAnalytics | null>;
  getAdminAnalytics(): Promise<AdminAnalytics>;

  createDispute(data: {
    vendorOrderId: string;
    orderId: string;
    buyerId: string;
    sellerId: string;
    reason: DisputeReason;
    description: string;
    refundAmountCents: number;
  }): Promise<DbDisputeRecord>;
  findDisputeById(id: string): Promise<DbDisputeRecord | null>;
  findDisputeByVendorOrderId(vendorOrderId: string): Promise<DbDisputeRecord | null>;
  listDisputes(filter?: { buyerId?: string; sellerId?: string }): Promise<DbDisputeRecord[]>;
  resolveDispute(
    id: string,
    data: {
      status: Extract<DisputeStatus, 'APPROVED_REFUND' | 'REJECTED'>;
      resolvedByUserId: string;
      resolutionNote: string;
    },
  ): Promise<DbDisputeRecord>;
}

export interface MarketplaceDb extends DbTxClient {
  transaction<T>(fn: (tx: DbTxClient) => Promise<T>): Promise<T>;
}

const PRODUCT_INCLUDE = {
  seller: true,
  category: true,
  variants: { orderBy: { createdAt: 'asc' as const } },
};

const CART_INCLUDE = {
  items: {
    orderBy: { createdAt: 'asc' as const },
    include: {
      variant: {
        include: {
          product: {
            include: { seller: true },
          },
        },
      },
    },
  },
};

const ORDER_INCLUDE = {
  vendorOrders: {
    orderBy: { createdAt: 'asc' as const },
    include: {
      seller: true,
      items: true,
    },
  },
};

type PrismaProductWithRelations = Prisma.ProductGetPayload<{ include: typeof PRODUCT_INCLUDE }>;
type PrismaCartWithRelations = Prisma.CartGetPayload<{ include: typeof CART_INCLUDE }>;
type PrismaOrderWithRelations = Prisma.OrderGetPayload<{ include: typeof ORDER_INCLUDE }>;
type PrismaVendorOrderWithRelations = Prisma.VendorOrderGetPayload<{
  include: { seller: true; items: true };
}>;

function mapProduct(record: PrismaProductWithRelations): DbProductRecord {
  return {
    id: record.id,
    sellerId: record.sellerId,
    sellerUserId: record.seller.userId,
    sellerStoreName: record.seller.storeName,
    sellerSlug: record.seller.slug,
    sellerStatus: record.seller.status,
    categoryId: record.categoryId,
    categoryName: record.category.name,
    categorySlug: record.category.slug,
    title: record.title,
    slug: record.slug,
    description: record.description,
    status: record.status,
    variants: record.variants,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

function mapCart(record: PrismaCartWithRelations): DbCartRecord {
  return {
    id: record.id,
    userId: record.userId,
    items: record.items.map((item) => ({
      id: item.id,
      cartId: item.cartId,
      variantId: item.variantId,
      quantity: item.quantity,
      context: {
        variant: item.variant,
        productId: item.variant.product.id,
        productTitle: item.variant.product.title,
        productSlug: item.variant.product.slug,
        productStatus: item.variant.product.status,
        sellerId: item.variant.product.sellerId,
        sellerStoreName: item.variant.product.seller.storeName,
        sellerStatus: item.variant.product.seller.status,
      },
    })),
  };
}

function mapVendorOrder(record: PrismaVendorOrderWithRelations): DbVendorOrderRecord {
  return {
    id: record.id,
    orderId: record.orderId,
    sellerId: record.sellerId,
    sellerStoreName: record.seller.storeName,
    status: record.status,
    subtotalCents: record.subtotalCents,
    items: record.items,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

function mapOrder(record: PrismaOrderWithRelations): DbOrderRecord {
  return {
    id: record.id,
    buyerId: record.buyerId,
    status: record.status,
    totalCents: record.totalCents,
    shippingAddress: record.shippingAddress as unknown as ShippingAddress,
    vendorOrders: record.vendorOrders.map(mapVendorOrder),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

function deriveOrderStatus(statuses: VendorOrderStatus[]): OrderStatus {
  if (statuses.every((s) => s === 'CANCELLED')) return 'CANCELLED';
  if (statuses.every((s) => s === 'DELIVERED')) return 'FULFILLED';
  if (statuses.some((s) => s === 'SHIPPED' || s === 'DELIVERED')) return 'PARTIALLY_FULFILLED';
  return 'CONFIRMED';
}

function wrapPrismaClient(client: PrismaClient | Prisma.TransactionClient): DbTxClient {
  return {
    findUserByEmail: (email) => client.user.findUnique({ where: { email } }),
    findUserById: (id) => client.user.findUnique({ where: { id } }),
    createUser: (data) => client.user.create({ data }),
    updateUserRole: (userId, role) => client.user.update({ where: { id: userId }, data: { role } }),

    createRefreshToken: (data) => client.refreshToken.create({ data }),
    findRefreshTokenByHash: (tokenHash) => client.refreshToken.findUnique({ where: { tokenHash } }),
    revokeRefreshToken: async (id, replacedByTokenId) => {
      await client.refreshToken.update({
        where: { id },
        data: { revokedAt: new Date(), ...(replacedByTokenId ? { replacedByTokenId } : {}) },
      });
    },
    revokeAllUserRefreshTokens: async (userId) => {
      await client.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    },

    findSellerByUserId: (userId) => client.sellerProfile.findUnique({ where: { userId } }),
    findSellerById: (id) => client.sellerProfile.findUnique({ where: { id } }),
    findSellerBySlug: (slug) => client.sellerProfile.findUnique({ where: { slug } }),
    createSellerProfile: (data) => client.sellerProfile.create({ data }),
    updateSellerProfile: (userId, data) =>
      client.sellerProfile.update({
        where: { userId },
        data,
      }),
    listSellerProfiles: (status) =>
      client.sellerProfile.findMany({
        where: status ? { status } : undefined,
        orderBy: { createdAt: 'desc' },
      }),
    updateSellerStatus: (id, status) =>
      client.sellerProfile.update({
        where: { id },
        data: { status },
      }),

    findCategoryById: (id) => client.category.findUnique({ where: { id } }),
    findCategoryBySlug: (slug) => client.category.findUnique({ where: { slug } }),
    createCategory: (data) => client.category.create({ data }),
    listCategories: () => client.category.findMany({ orderBy: { name: 'asc' } }),

    findProductById: async (id) => {
      const record = await client.product.findUnique({
        where: { id },
        include: PRODUCT_INCLUDE,
      });
      return record ? mapProduct(record) : null;
    },
    findProductBySlug: async (slug) => {
      const record = await client.product.findUnique({
        where: { slug },
        include: PRODUCT_INCLUDE,
      });
      return record ? mapProduct(record) : null;
    },
    findVariantBySku: (sku) => client.productVariant.findUnique({ where: { sku } }),
    findVariantById: (id) => client.productVariant.findUnique({ where: { id } }),
    findVariantContext: async (variantId) => {
      const variant = await client.productVariant.findUnique({
        where: { id: variantId },
        include: { product: { include: { seller: true } } },
      });
      if (!variant) return null;
      return {
        variant,
        productId: variant.product.id,
        productTitle: variant.product.title,
        productSlug: variant.product.slug,
        productStatus: variant.product.status,
        sellerId: variant.product.sellerId,
        sellerStoreName: variant.product.seller.storeName,
        sellerStatus: variant.product.seller.status,
      };
    },
    createProductWithVariants: async (data) => {
      const created = await client.product.create({
        data: {
          sellerId: data.sellerId,
          categoryId: data.categoryId,
          title: data.title,
          slug: data.slug,
          description: data.description,
          status: data.status,
          variants: {
            create: data.variants,
          },
        },
        include: PRODUCT_INCLUDE,
      });
      return mapProduct(created);
    },
    updateProduct: async (id, data) => {
      const updated = await client.product.update({
        where: { id },
        data,
        include: PRODUCT_INCLUDE,
      });
      return mapProduct(updated);
    },
    listSellerProducts: async (sellerId) => {
      const records = await client.product.findMany({
        where: { sellerId },
        include: PRODUCT_INCLUDE,
        orderBy: { createdAt: 'desc' },
      });
      return records.map(mapProduct);
    },
    listPublicCatalog: async (query) => {
      const where: Prisma.ProductWhereInput = {
        status: 'ACTIVE',
        seller: { status: 'APPROVED' },
        ...(query.categorySlug ? { category: { slug: query.categorySlug } } : {}),
        ...(query.search
          ? {
              OR: [
                { title: { contains: query.search, mode: 'insensitive' } },
                { description: { contains: query.search, mode: 'insensitive' } },
              ],
            }
          : {}),
        ...(query.minPriceCents !== undefined || query.maxPriceCents !== undefined
          ? {
              variants: {
                some: {
                  priceCents: {
                    ...(query.minPriceCents !== undefined ? { gte: query.minPriceCents } : {}),
                    ...(query.maxPriceCents !== undefined ? { lte: query.maxPriceCents } : {}),
                  },
                },
              },
            }
          : {}),
      };

      const skip = (query.page - 1) * query.limit;
      const [records, total] = await Promise.all([
        client.product.findMany({
          where,
          include: PRODUCT_INCLUDE,
          orderBy: { createdAt: 'desc' },
          skip,
          take: query.limit,
        }),
        client.product.count({ where }),
      ]);

      return { items: records.map(mapProduct), total };
    },
    adjustVariantStockAtomic: async (variantId, delta) => {
      const rows = await client.$queryRaw<DbProductVariantRecord[]>`
        UPDATE product_variants
        SET stock = stock + ${delta},
            version = version + 1,
            "updatedAt" = NOW()
        WHERE id = ${variantId}
          AND (stock + ${delta}) >= "reservedStock"
          AND (stock + ${delta}) >= 0
        RETURNING id, "productId", sku, title, "priceCents", stock, "reservedStock", version, "createdAt", "updatedAt"
      `;
      return rows[0] ?? null;
    },
    reserveVariantStockAtomic: async (variantId, quantity) => {
      const rows = await client.$queryRaw<DbProductVariantRecord[]>`
        UPDATE product_variants
        SET "reservedStock" = "reservedStock" + ${quantity},
            version = version + 1,
            "updatedAt" = NOW()
        WHERE id = ${variantId}
          AND (stock - "reservedStock") >= ${quantity}
        RETURNING id, "productId", sku, title, "priceCents", stock, "reservedStock", version, "createdAt", "updatedAt"
      `;
      return rows[0] ?? null;
    },

    getOrCreateCart: async (userId) => {
      const existing = await client.cart.findUnique({
        where: { userId },
        include: CART_INCLUDE,
      });
      if (existing) return mapCart(existing);

      const created = await client.cart.create({
        data: { userId },
        include: CART_INCLUDE,
      });
      return mapCart(created);
    },
    upsertCartItem: async (cartId, variantId, quantity) => {
      await client.cartItem.upsert({
        where: { cartId_variantId: { cartId, variantId } },
        create: { cartId, variantId, quantity },
        update: { quantity },
      });
    },
    updateCartItemQuantity: async (cartId, itemId, quantity) => {
      const result = await client.cartItem.updateMany({
        where: { id: itemId, cartId },
        data: { quantity },
      });
      return result.count > 0;
    },
    removeCartItem: async (cartId, itemId) => {
      const result = await client.cartItem.deleteMany({
        where: { id: itemId, cartId },
      });
      return result.count > 0;
    },
    clearCart: async (cartId) => {
      await client.cartItem.deleteMany({ where: { cartId } });
    },

    findIdempotencyRecord: (userId, scope, key) =>
      client.idempotencyRecord.findUnique({
        where: { userId_scope_key: { userId, scope, key } },
      }),
    saveIdempotencyRecord: (data) =>
      client.idempotencyRecord.create({
        data: {
          userId: data.userId,
          scope: data.scope,
          key: data.key,
          requestHash: data.requestHash,
          statusCode: data.statusCode,
          responseBody: data.responseBody as Prisma.InputJsonValue,
        },
      }),

    createOrderWithSplits: async (data) => {
      const created = await client.order.create({
        data: {
          buyerId: data.buyerId,
          status: 'CONFIRMED',
          totalCents: data.totalCents,
          shippingAddress: data.shippingAddress as unknown as Prisma.InputJsonValue,
          vendorOrders: {
            create: data.vendorSplits.map((split) => ({
              sellerId: split.sellerId,
              status: 'CONFIRMED',
              subtotalCents: split.subtotalCents,
              items: {
                create: split.items,
              },
            })),
          },
        },
        include: ORDER_INCLUDE,
      });
      return mapOrder(created);
    },
    listBuyerOrders: async (buyerId) => {
      const orders = await client.order.findMany({
        where: { buyerId },
        include: ORDER_INCLUDE,
        orderBy: { createdAt: 'desc' },
      });
      return orders.map(mapOrder);
    },
    findOrderById: async (orderId) => {
      const order = await client.order.findUnique({
        where: { id: orderId },
        include: ORDER_INCLUDE,
      });
      return order ? mapOrder(order) : null;
    },
    listSellerVendorOrders: async (sellerId) => {
      const vendorOrders = await client.vendorOrder.findMany({
        where: { sellerId },
        include: { seller: true, items: true },
        orderBy: { createdAt: 'desc' },
      });
      return vendorOrders.map(mapVendorOrder);
    },
    findVendorOrderById: async (vendorOrderId) => {
      const vendorOrder = await client.vendorOrder.findUnique({
        where: { id: vendorOrderId },
        include: { seller: true, items: true },
      });
      return vendorOrder ? mapVendorOrder(vendorOrder) : null;
    },
    updateVendorOrderStatus: async (vendorOrderId, status) => {
      const updated = await client.vendorOrder.update({
        where: { id: vendorOrderId },
        data: { status },
        include: { seller: true, items: true },
      });
      const siblings = await client.vendorOrder.findMany({
        where: { orderId: updated.orderId },
        select: { status: true },
      });
      await client.order.update({
        where: { id: updated.orderId },
        data: { status: deriveOrderStatus(siblings.map((s) => s.status)) },
      });
      return mapVendorOrder(updated);
    },

    commitVariantStockAtomic: async (variantId, quantity) => {
      const rows = await client.$queryRaw<DbProductVariantRecord[]>`
        UPDATE product_variants
        SET stock = stock - ${quantity},
            "reservedStock" = "reservedStock" - ${quantity},
            version = version + 1,
            "updatedAt" = NOW()
        WHERE id = ${variantId}
          AND stock >= ${quantity}
          AND "reservedStock" >= ${quantity}
        RETURNING id, "productId", sku, title, "priceCents", stock, "reservedStock", version, "createdAt", "updatedAt"
      `;
      return rows[0] ?? null;
    },
    releaseVariantStockAtomic: async (variantId, quantity) => {
      const rows = await client.$queryRaw<DbProductVariantRecord[]>`
        UPDATE product_variants
        SET "reservedStock" = GREATEST(0, "reservedStock" - ${quantity}),
            version = version + 1,
            "updatedAt" = NOW()
        WHERE id = ${variantId}
        RETURNING id, "productId", sku, title, "priceCents", stock, "reservedStock", version, "createdAt", "updatedAt"
      `;
      return rows[0] ?? null;
    },
    cancelOrderAndVendorOrders: async (orderId) => {
      await client.vendorOrder.updateMany({
        where: { orderId },
        data: { status: 'CANCELLED' },
      });
      await client.order.update({
        where: { id: orderId },
        data: { status: 'CANCELLED' },
      });
    },

    findPaymentIntentByOrderId: (orderId) =>
      client.paymentIntent.findUnique({ where: { orderId } }),
    findPaymentIntentById: (id) => client.paymentIntent.findUnique({ where: { id } }),
    createPaymentIntent: (data) => client.paymentIntent.create({ data }),
    updatePaymentIntentStatus: (id, status, failureReason) =>
      client.paymentIntent.update({
        where: { id },
        data: { status, ...(failureReason !== undefined ? { failureReason } : {}) },
      }),

    findWebhookEvent: (provider, eventId) =>
      client.webhookEvent.findUnique({ where: { provider_eventId: { provider, eventId } } }),
    createWebhookEvent: (data) =>
      client.webhookEvent.create({
        data: {
          provider: data.provider,
          eventId: data.eventId,
          eventType: data.eventType,
          payload: data.payload as Prisma.InputJsonValue,
        },
      }),

    createSellerPayout: async (data) => {
      const created = await client.sellerPayout.create({
        data,
        include: { seller: true },
      });
      return {
        ...created,
        sellerStoreName: created.seller.storeName,
      };
    },
    listSellerPayouts: async (sellerId) => {
      const rows = await client.sellerPayout.findMany({
        where: { sellerId },
        include: { seller: true },
        orderBy: { createdAt: 'desc' },
      });
      return rows.map((r) => ({ ...r, sellerStoreName: r.seller.storeName }));
    },
    listAllPayouts: async (status) => {
      const rows = await client.sellerPayout.findMany({
        where: status ? { status } : undefined,
        include: { seller: true },
        orderBy: { createdAt: 'desc' },
      });
      return rows.map((r) => ({ ...r, sellerStoreName: r.seller.storeName }));
    },
    findSellerPayoutById: async (id) => {
      const row = await client.sellerPayout.findUnique({
        where: { id },
        include: { seller: true },
      });
      return row ? { ...row, sellerStoreName: row.seller.storeName } : null;
    },
    markSellerPayoutPaid: async (id) => {
      const updated = await client.sellerPayout.update({
        where: { id },
        data: { status: 'PAID', paidAt: new Date() },
        include: { seller: true },
      });
      return { ...updated, sellerStoreName: updated.seller.storeName };
    },

    hasBuyerPurchasedProduct: async (buyerId, productId) => {
      const match = await client.orderItem.findFirst({
        where: {
          variant: { productId },
          vendorOrder: {
            status: { not: 'CANCELLED' },
            order: {
              buyerId,
              status: { not: 'CANCELLED' },
            },
          },
        },
        select: { id: true },
      });
      return Boolean(match);
    },
    createReview: async (data) => {
      const created = await client.review.create({
        data,
        include: { buyer: { select: { fullName: true } } },
      });
      return { ...created, buyerName: created.buyer.fullName };
    },
    findReviewById: async (id) => {
      const found = await client.review.findUnique({
        where: { id },
        include: { buyer: { select: { fullName: true } } },
      });
      return found ? { ...found, buyerName: found.buyer.fullName } : null;
    },
    findReviewByProductAndBuyer: async (productId, buyerId) => {
      const found = await client.review.findUnique({
        where: { productId_buyerId: { productId, buyerId } },
        include: { buyer: { select: { fullName: true } } },
      });
      return found ? { ...found, buyerName: found.buyer.fullName } : null;
    },
    updateReview: async (id, data) => {
      const updated = await client.review.update({
        where: { id },
        data,
        include: { buyer: { select: { fullName: true } } },
      });
      return { ...updated, buyerName: updated.buyer.fullName };
    },
    deleteReview: async (id) => {
      await client.review.delete({ where: { id } });
    },
    listProductReviews: async (productId, includeHidden = false) => {
      const rows = await client.review.findMany({
        where: {
          productId,
          ...(includeHidden ? {} : { status: 'PUBLISHED' }),
        },
        include: { buyer: { select: { fullName: true } } },
        orderBy: { createdAt: 'desc' },
      });
      return rows.map((r) => ({ ...r, buyerName: r.buyer.fullName }));
    },
    moderateReviewStatus: async (id, status) => {
      const updated = await client.review.update({
        where: { id },
        data: { status },
        include: { buyer: { select: { fullName: true } } },
      });
      return { ...updated, buyerName: updated.buyer.fullName };
    },

    createAiProposal: async (data) => {
      const created = await client.aiActionProposal.create({
        data: {
          ...data,
          parameters: data.parameters as Prisma.InputJsonValue,
        },
      });
      return {
        ...created,
        parameters: created.parameters as Record<string, unknown>,
      };
    },
    findAiProposalById: async (id) => {
      const found = await client.aiActionProposal.findUnique({ where: { id } });
      return found ? { ...found, parameters: found.parameters as Record<string, unknown> } : null;
    },
    listAiProposals: async (requestedByUserId) => {
      const rows = await client.aiActionProposal.findMany({
        where: requestedByUserId ? { requestedByUserId } : undefined,
        orderBy: { createdAt: 'desc' },
      });
      return rows.map((r) => ({ ...r, parameters: r.parameters as Record<string, unknown> }));
    },
    decideAiProposal: async (id, data) => {
      const updated = await client.aiActionProposal.update({
        where: { id },
        data: {
          status: data.status,
          reviewedByUserId: data.reviewedByUserId,
          reviewNote: data.reviewNote ?? null,
          reviewedAt: new Date(),
        },
      });
      return {
        ...updated,
        parameters: updated.parameters as Record<string, unknown>,
      };
    },

    createAuditLog: async (data) => {
      const created = await client.auditLog.create({
        data: {
          ...data,
          metadata: data.metadata as Prisma.InputJsonValue,
        },
      });
      return { ...created, metadata: created.metadata as Record<string, unknown> };
    },
    listAuditLogs: async (limit = 50) => {
      const rows = await client.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: limit,
      });
      return rows.map((r) => ({ ...r, metadata: r.metadata as Record<string, unknown> }));
    },
    getSellerAnalytics: async (sellerId) => {
      const seller = await client.sellerProfile.findUnique({ where: { id: sellerId } });
      if (!seller) return null;

      const [products, vendorOrders, payouts, reviews] = await Promise.all([
        client.product.findMany({
          where: { sellerId },
          include: { variants: true },
        }),
        client.vendorOrder.findMany({
          where: { sellerId },
        }),
        client.sellerPayout.findMany({
          where: { sellerId },
        }),
        client.review.findMany({
          where: { status: 'PUBLISHED', product: { sellerId } },
          select: { rating: true },
        }),
      ]);

      const lowStockVariants = products.flatMap((p) =>
        p.variants
          .map((v) => ({
            variantId: v.id,
            productId: p.id,
            productTitle: p.title,
            sku: v.sku,
            availableStock: Math.max(0, v.stock - v.reservedStock),
          }))
          .filter((v) => v.availableStock <= 5),
      );

      const activeVendorOrders = vendorOrders.filter((vo) => vo.status !== 'CANCELLED');
      const grossRevenueCents = activeVendorOrders.reduce((s, vo) => s + vo.subtotalCents, 0);
      const netPayoutCents = payouts.reduce((s, p) => s + p.netCents, 0);
      const pendingPayoutCents = payouts
        .filter((p) => p.status === 'PENDING')
        .reduce((s, p) => s + p.netCents, 0);

      const ratingSum = reviews.reduce((s, r) => s + r.rating, 0);

      return {
        sellerId: seller.id,
        storeName: seller.storeName,
        totalProducts: products.length,
        activeProducts: products.filter((p) => p.status === 'ACTIVE').length,
        totalVendorOrders: vendorOrders.length,
        deliveredOrders: vendorOrders.filter((vo) => vo.status === 'DELIVERED').length,
        grossRevenueCents,
        netPayoutCents,
        pendingPayoutCents,
        totalReviews: reviews.length,
        averageRating: reviews.length > 0 ? Number((ratingSum / reviews.length).toFixed(2)) : 0,
        lowStockVariants,
      };
    },
    getAdminAnalytics: async () => {
      const [
        totalUsers,
        pendingSellers,
        approvedSellers,
        suspendedSellers,
        totalActiveProducts,
        orders,
        payouts,
        pendingAiProposals,
      ] = await Promise.all([
        client.user.count(),
        client.sellerProfile.count({ where: { status: 'PENDING' } }),
        client.sellerProfile.count({ where: { status: 'APPROVED' } }),
        client.sellerProfile.count({ where: { status: 'SUSPENDED' } }),
        client.product.count({ where: { status: 'ACTIVE', seller: { status: 'APPROVED' } } }),
        client.order.findMany({
          where: { status: { not: 'CANCELLED' } },
          select: { totalCents: true },
        }),
        client.sellerPayout.findMany({ select: { platformFeeCents: true } }),
        client.aiActionProposal.count({ where: { status: 'PENDING_APPROVAL' } }),
      ]);

      return {
        totalUsers,
        sellers: {
          pending: pendingSellers,
          approved: approvedSellers,
          suspended: suspendedSellers,
        },
        totalActiveProducts,
        totalOrders: orders.length,
        gmvCents: orders.reduce((s, o) => s + o.totalCents, 0),
        platformFeeRevenueCents: payouts.reduce((s, p) => s + p.platformFeeCents, 0),
        pendingAiProposals,
      };
    },

    createDispute: (data) => client.dispute.create({ data }),
    findDisputeById: (id) => client.dispute.findUnique({ where: { id } }),
    findDisputeByVendorOrderId: (vendorOrderId) =>
      client.dispute.findUnique({ where: { vendorOrderId } }),
    listDisputes: (filter) =>
      client.dispute.findMany({
        where: filter,
        orderBy: { createdAt: 'desc' },
      }),
    resolveDispute: (id, data) =>
      client.dispute.update({
        where: { id },
        data: {
          status: data.status,
          resolvedByUserId: data.resolvedByUserId,
          resolutionNote: data.resolutionNote,
          resolvedAt: new Date(),
        },
      }),
  };
}

export function createPrismaMarketplaceDb(client: PrismaClient = prisma): MarketplaceDb {
  return {
    ...wrapPrismaClient(client),
    transaction: (fn) => client.$transaction((tx) => fn(wrapPrismaClient(tx))),
  };
}
