import crypto from 'node:crypto';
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
import type {
  DbAiProposalRecord,
  DbAuditLogRecord,
  DbCartRecord,
  DbCategoryRecord,
  DbDisputeRecord,
  DbIdempotencyRecord,
  DbOrderItemRecord,
  DbOrderRecord,
  DbPaymentIntentRecord,
  DbProductRecord,
  DbProductVariantRecord,
  DbRefreshTokenRecord,
  DbReviewRecord,
  DbSellerPayoutRecord,
  DbSellerProfileRecord,
  DbTxClient,
  DbUserRecord,
  DbVariantContext,
  DbVendorOrderRecord,
  DbWebhookEventRecord,
  MarketplaceDb,
} from '../../src/lib/db.js';
import { hashPassword } from '../../src/lib/password.js';

interface InternalProductRow {
  id: string;
  sellerId: string;
  categoryId: string;
  title: string;
  slug: string;
  description: string | null;
  status: ProductStatus;
  createdAt: Date;
  updatedAt: Date;
}

interface InternalCartRow {
  id: string;
  userId: string;
}

interface InternalCartItemRow {
  id: string;
  cartId: string;
  variantId: string;
  quantity: number;
}

interface InternalOrderRow {
  id: string;
  buyerId: string;
  status: OrderStatus;
  totalCents: number;
  shippingAddress: ShippingAddress;
  createdAt: Date;
  updatedAt: Date;
}

interface InternalVendorOrderRow {
  id: string;
  orderId: string;
  sellerId: string;
  status: VendorOrderStatus;
  subtotalCents: number;
  createdAt: Date;
  updatedAt: Date;
}

interface StoreState {
  users: DbUserRecord[];
  refreshTokens: DbRefreshTokenRecord[];
  sellers: DbSellerProfileRecord[];
  categories: DbCategoryRecord[];
  products: InternalProductRow[];
  variants: DbProductVariantRecord[];
  carts: InternalCartRow[];
  cartItems: InternalCartItemRow[];
  orders: InternalOrderRow[];
  vendorOrders: InternalVendorOrderRow[];
  orderItems: DbOrderItemRecord[];
  idempotencyRecords: DbIdempotencyRecord[];
  paymentIntents: DbPaymentIntentRecord[];
  webhookEvents: DbWebhookEventRecord[];
  payouts: DbSellerPayoutRecord[];
  reviews: DbReviewRecord[];
  aiProposals: DbAiProposalRecord[];
  auditLogs: DbAuditLogRecord[];
  disputes: DbDisputeRecord[];
}

export class InMemoryMarketplaceDb implements MarketplaceDb {
  private state: StoreState = {
    users: [],
    refreshTokens: [],
    sellers: [],
    categories: [],
    products: [],
    variants: [],
    carts: [],
    cartItems: [],
    orders: [],
    vendorOrders: [],
    orderItems: [],
    idempotencyRecords: [],
    paymentIntents: [],
    webhookEvents: [],
    payouts: [],
    reviews: [],
    aiProposals: [],
    auditLogs: [],
    disputes: [],
  };

  async seedAdmin(
    email = 'admin@marketsphere.local',
    password = 'AdminPassword123!',
  ): Promise<DbUserRecord> {
    return this.createUser({
      email,
      passwordHash: await hashPassword(password),
      fullName: 'Platform Admin',
      role: 'ADMIN',
    });
  }

  async transaction<T>(fn: (tx: DbTxClient) => Promise<T>): Promise<T> {
    const snapshot: StoreState = {
      users: this.state.users.map((u) => ({ ...u })),
      refreshTokens: this.state.refreshTokens.map((t) => ({ ...t })),
      sellers: this.state.sellers.map((s) => ({ ...s })),
      categories: this.state.categories.map((c) => ({ ...c })),
      products: this.state.products.map((p) => ({ ...p })),
      variants: this.state.variants.map((v) => ({ ...v })),
      carts: this.state.carts.map((c) => ({ ...c })),
      cartItems: this.state.cartItems.map((ci) => ({ ...ci })),
      orders: this.state.orders.map((o) => ({ ...o })),
      vendorOrders: this.state.vendorOrders.map((vo) => ({ ...vo })),
      orderItems: this.state.orderItems.map((oi) => ({ ...oi })),
      idempotencyRecords: this.state.idempotencyRecords.map((ir) => ({ ...ir })),
      paymentIntents: this.state.paymentIntents.map((pi) => ({ ...pi })),
      webhookEvents: this.state.webhookEvents.map((we) => ({ ...we })),
      payouts: this.state.payouts.map((p) => ({ ...p })),
      reviews: this.state.reviews.map((r) => ({ ...r })),
      aiProposals: this.state.aiProposals.map((ap) => ({ ...ap })),
      auditLogs: this.state.auditLogs.map((al) => ({ ...al })),
      disputes: this.state.disputes.map((d) => ({ ...d })),
    };

    try {
      return await fn(this);
    } catch (error) {
      this.state = snapshot;
      throw error;
    }
  }

  private hydrateProduct(product: InternalProductRow): DbProductRecord {
    const seller = this.state.sellers.find((s) => s.id === product.sellerId);
    const category = this.state.categories.find((c) => c.id === product.categoryId);
    if (!seller || !category) {
      throw new Error('Broken product foreign key in InMemoryMarketplaceDb');
    }

    return {
      ...product,
      sellerUserId: seller.userId,
      sellerStoreName: seller.storeName,
      sellerSlug: seller.slug,
      sellerStatus: seller.status,
      categoryName: category.name,
      categorySlug: category.slug,
      variants: this.state.variants.filter((v) => v.productId === product.id),
    };
  }

  async findUserByEmail(email: string): Promise<DbUserRecord | null> {
    return this.state.users.find((u) => u.email === email) ?? null;
  }

  async findUserById(id: string): Promise<DbUserRecord | null> {
    return this.state.users.find((u) => u.id === id) ?? null;
  }

  async createUser(data: {
    email: string;
    passwordHash: string;
    fullName: string;
    role: UserRole;
  }): Promise<DbUserRecord> {
    const now = new Date();
    const record: DbUserRecord = {
      id: `usr_${crypto.randomUUID()}`,
      email: data.email,
      passwordHash: data.passwordHash,
      fullName: data.fullName,
      role: data.role,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
    this.state.users.push(record);
    return record;
  }

  async updateUserRole(userId: string, role: UserRole): Promise<DbUserRecord> {
    const user = this.state.users.find((u) => u.id === userId);
    if (!user) throw new Error('User not found');
    user.role = role;
    user.updatedAt = new Date();
    return user;
  }

  async createRefreshToken(data: {
    tokenHash: string;
    userId: string;
    expiresAt: Date;
  }): Promise<DbRefreshTokenRecord> {
    const record: DbRefreshTokenRecord = {
      id: `rt_${crypto.randomUUID()}`,
      tokenHash: data.tokenHash,
      userId: data.userId,
      expiresAt: data.expiresAt,
      revokedAt: null,
      replacedByTokenId: null,
      createdAt: new Date(),
    };
    this.state.refreshTokens.push(record);
    return record;
  }

  async findRefreshTokenByHash(tokenHash: string): Promise<DbRefreshTokenRecord | null> {
    return this.state.refreshTokens.find((t) => t.tokenHash === tokenHash) ?? null;
  }

  async revokeRefreshToken(id: string, replacedByTokenId?: string): Promise<void> {
    const token = this.state.refreshTokens.find((t) => t.id === id);
    if (token) {
      token.revokedAt = new Date();
      if (replacedByTokenId) {
        token.replacedByTokenId = replacedByTokenId;
      }
    }
  }

  async revokeAllUserRefreshTokens(userId: string): Promise<void> {
    const now = new Date();
    for (const token of this.state.refreshTokens) {
      if (token.userId === userId && token.revokedAt === null) {
        token.revokedAt = now;
      }
    }
  }

  async findSellerByUserId(userId: string): Promise<DbSellerProfileRecord | null> {
    return this.state.sellers.find((s) => s.userId === userId) ?? null;
  }

  async findSellerById(id: string): Promise<DbSellerProfileRecord | null> {
    return this.state.sellers.find((s) => s.id === id) ?? null;
  }

  async findSellerBySlug(slug: string): Promise<DbSellerProfileRecord | null> {
    return this.state.sellers.find((s) => s.slug === slug) ?? null;
  }

  async createSellerProfile(data: {
    userId: string;
    storeName: string;
    slug: string;
    description?: string;
  }): Promise<DbSellerProfileRecord> {
    const now = new Date();
    const record: DbSellerProfileRecord = {
      id: `sel_${crypto.randomUUID()}`,
      userId: data.userId,
      storeName: data.storeName,
      slug: data.slug,
      description: data.description ?? null,
      status: 'PENDING',
      createdAt: now,
      updatedAt: now,
    };
    this.state.sellers.push(record);
    return record;
  }

  async updateSellerProfile(
    userId: string,
    data: { storeName?: string; description?: string },
  ): Promise<DbSellerProfileRecord> {
    const seller = this.state.sellers.find((s) => s.userId === userId);
    if (!seller) throw new Error('Seller not found');
    if (data.storeName !== undefined) seller.storeName = data.storeName;
    if (data.description !== undefined) seller.description = data.description;
    seller.updatedAt = new Date();
    return seller;
  }

  async listSellerProfiles(status?: SellerStatus): Promise<DbSellerProfileRecord[]> {
    const filtered = status
      ? this.state.sellers.filter((s) => s.status === status)
      : [...this.state.sellers];
    return filtered.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async updateSellerStatus(id: string, status: SellerStatus): Promise<DbSellerProfileRecord> {
    const seller = this.state.sellers.find((s) => s.id === id);
    if (!seller) throw new Error('Seller not found');
    seller.status = status;
    seller.updatedAt = new Date();
    return seller;
  }

  async findCategoryById(id: string): Promise<DbCategoryRecord | null> {
    return this.state.categories.find((c) => c.id === id) ?? null;
  }

  async findCategoryBySlug(slug: string): Promise<DbCategoryRecord | null> {
    return this.state.categories.find((c) => c.slug === slug) ?? null;
  }

  async createCategory(data: {
    name: string;
    slug: string;
    description?: string;
  }): Promise<DbCategoryRecord> {
    const now = new Date();
    const record: DbCategoryRecord = {
      id: `cat_${crypto.randomUUID()}`,
      name: data.name,
      slug: data.slug,
      description: data.description ?? null,
      createdAt: now,
      updatedAt: now,
    };
    this.state.categories.push(record);
    return record;
  }

  async listCategories(): Promise<DbCategoryRecord[]> {
    return [...this.state.categories].sort((a, b) => a.name.localeCompare(b.name));
  }

  async findProductById(id: string): Promise<DbProductRecord | null> {
    const product = this.state.products.find((p) => p.id === id);
    return product ? this.hydrateProduct(product) : null;
  }

  async findProductBySlug(slug: string): Promise<DbProductRecord | null> {
    const product = this.state.products.find((p) => p.slug === slug);
    return product ? this.hydrateProduct(product) : null;
  }

  async findVariantBySku(sku: string): Promise<DbProductVariantRecord | null> {
    return this.state.variants.find((v) => v.sku === sku) ?? null;
  }

  async findVariantById(id: string): Promise<DbProductVariantRecord | null> {
    return this.state.variants.find((v) => v.id === id) ?? null;
  }

  async createProductWithVariants(data: {
    sellerId: string;
    categoryId: string;
    title: string;
    slug: string;
    description?: string;
    status: Extract<ProductStatus, 'DRAFT' | 'ACTIVE'>;
    variants: Array<{ sku: string; title: string; priceCents: number; stock: number }>;
  }): Promise<DbProductRecord> {
    const now = new Date();
    const product: InternalProductRow = {
      id: `prd_${crypto.randomUUID()}`,
      sellerId: data.sellerId,
      categoryId: data.categoryId,
      title: data.title,
      slug: data.slug,
      description: data.description ?? null,
      status: data.status,
      createdAt: now,
      updatedAt: now,
    };
    this.state.products.push(product);

    for (const variant of data.variants) {
      this.state.variants.push({
        id: `var_${crypto.randomUUID()}`,
        productId: product.id,
        sku: variant.sku,
        title: variant.title,
        priceCents: variant.priceCents,
        stock: variant.stock,
        reservedStock: 0,
        version: 0,
        createdAt: now,
        updatedAt: now,
      });
    }

    return this.hydrateProduct(product);
  }

  async updateProduct(
    id: string,
    data: { title?: string; description?: string; categoryId?: string; status?: ProductStatus },
  ): Promise<DbProductRecord> {
    const product = this.state.products.find((p) => p.id === id);
    if (!product) throw new Error('Product not found');
    if (data.title !== undefined) product.title = data.title;
    if (data.description !== undefined) product.description = data.description;
    if (data.categoryId !== undefined) product.categoryId = data.categoryId;
    if (data.status !== undefined) product.status = data.status;
    product.updatedAt = new Date();
    return this.hydrateProduct(product);
  }

  async listSellerProducts(sellerId: string): Promise<DbProductRecord[]> {
    return this.state.products
      .filter((p) => p.sellerId === sellerId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((p) => this.hydrateProduct(p));
  }

  async listPublicCatalog(
    query: CatalogQuery,
  ): Promise<{ items: DbProductRecord[]; total: number }> {
    const hydrated = this.state.products
      .map((p) => this.hydrateProduct(p))
      .filter((p) => p.status === 'ACTIVE' && p.sellerStatus === 'APPROVED')
      .filter((p) => (query.categorySlug ? p.categorySlug === query.categorySlug : true))
      .filter((p) => {
        if (!query.search) return true;
        const needle = query.search.toLowerCase();
        return (
          p.title.toLowerCase().includes(needle) ||
          (p.description?.toLowerCase().includes(needle) ?? false)
        );
      })
      .filter((p) => {
        if (query.minPriceCents === undefined && query.maxPriceCents === undefined) return true;
        return p.variants.some((v) => {
          const aboveMin = query.minPriceCents === undefined || v.priceCents >= query.minPriceCents;
          const belowMax = query.maxPriceCents === undefined || v.priceCents <= query.maxPriceCents;
          return aboveMin && belowMax;
        });
      })
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    const start = (query.page - 1) * query.limit;
    return {
      items: hydrated.slice(start, start + query.limit),
      total: hydrated.length,
    };
  }

  async adjustVariantStockAtomic(
    variantId: string,
    delta: number,
  ): Promise<DbProductVariantRecord | null> {
    const variant = this.state.variants.find((v) => v.id === variantId);
    if (!variant) return null;

    const nextStock = variant.stock + delta;
    if (nextStock < 0 || nextStock < variant.reservedStock) {
      return null;
    }

    variant.stock = nextStock;
    variant.version += 1;
    variant.updatedAt = new Date();
    return { ...variant };
  }

  async reserveVariantStockAtomic(
    variantId: string,
    quantity: number,
  ): Promise<DbProductVariantRecord | null> {
    const variant = this.state.variants.find((v) => v.id === variantId);
    if (!variant) return null;

    if (variant.stock - variant.reservedStock < quantity) {
      return null;
    }

    variant.reservedStock += quantity;
    variant.version += 1;
    variant.updatedAt = new Date();
    return { ...variant };
  }

  async findVariantContext(variantId: string): Promise<DbVariantContext | null> {
    const variant = this.state.variants.find((v) => v.id === variantId);
    if (!variant) return null;
    const product = this.state.products.find((p) => p.id === variant.productId);
    if (!product) return null;
    const seller = this.state.sellers.find((s) => s.id === product.sellerId);
    if (!seller) return null;

    return {
      variant: { ...variant },
      productId: product.id,
      productTitle: product.title,
      productSlug: product.slug,
      productStatus: product.status,
      sellerId: seller.id,
      sellerStoreName: seller.storeName,
      sellerStatus: seller.status,
    };
  }

  async getOrCreateCart(userId: string): Promise<DbCartRecord> {
    let cart = this.state.carts.find((c) => c.userId === userId);
    if (!cart) {
      cart = { id: `crt_${crypto.randomUUID()}`, userId };
      this.state.carts.push(cart);
    }
    const items = this.state.cartItems
      .filter((ci) => ci.cartId === cart.id)
      .map((ci) => {
        const context = this.state.variants.find((v) => v.id === ci.variantId);
        if (!context) throw new Error('Missing variant in cart');
        const product = this.state.products.find((p) => p.id === context.productId)!;
        const seller = this.state.sellers.find((s) => s.id === product.sellerId)!;
        return {
          id: ci.id,
          cartId: ci.cartId,
          variantId: ci.variantId,
          quantity: ci.quantity,
          context: {
            variant: { ...context },
            productId: product.id,
            productTitle: product.title,
            productSlug: product.slug,
            productStatus: product.status,
            sellerId: seller.id,
            sellerStoreName: seller.storeName,
            sellerStatus: seller.status,
          },
        };
      });
    return { id: cart.id, userId: cart.userId, items };
  }

  async upsertCartItem(cartId: string, variantId: string, quantity: number): Promise<void> {
    const existing = this.state.cartItems.find(
      (ci) => ci.cartId === cartId && ci.variantId === variantId,
    );
    if (existing) {
      existing.quantity = quantity;
    } else {
      this.state.cartItems.push({
        id: `ci_${crypto.randomUUID()}`,
        cartId,
        variantId,
        quantity,
      });
    }
  }

  async updateCartItemQuantity(cartId: string, itemId: string, quantity: number): Promise<boolean> {
    const item = this.state.cartItems.find((ci) => ci.id === itemId && ci.cartId === cartId);
    if (!item) return false;
    item.quantity = quantity;
    return true;
  }

  async removeCartItem(cartId: string, itemId: string): Promise<boolean> {
    const idx = this.state.cartItems.findIndex((ci) => ci.id === itemId && ci.cartId === cartId);
    if (idx === -1) return false;
    this.state.cartItems.splice(idx, 1);
    return true;
  }

  async clearCart(cartId: string): Promise<void> {
    this.state.cartItems = this.state.cartItems.filter((ci) => ci.cartId !== cartId);
  }

  async findIdempotencyRecord(
    userId: string,
    scope: string,
    key: string,
  ): Promise<DbIdempotencyRecord | null> {
    return (
      this.state.idempotencyRecords.find(
        (ir) => ir.userId === userId && ir.scope === scope && ir.key === key,
      ) ?? null
    );
  }

  async saveIdempotencyRecord(data: {
    userId: string;
    scope: string;
    key: string;
    requestHash: string;
    statusCode: number;
    responseBody: unknown;
  }): Promise<DbIdempotencyRecord> {
    const record: DbIdempotencyRecord = {
      id: `idp_${crypto.randomUUID()}`,
      ...data,
      createdAt: new Date(),
    };
    this.state.idempotencyRecords.push(record);
    return record;
  }

  private hydrateVendorOrder(vo: InternalVendorOrderRow): DbVendorOrderRecord {
    const seller = this.state.sellers.find((s) => s.id === vo.sellerId)!;
    return {
      ...vo,
      sellerStoreName: seller.storeName,
      items: this.state.orderItems.filter((oi) => oi.vendorOrderId === vo.id),
    };
  }

  private hydrateOrder(order: InternalOrderRow): DbOrderRecord {
    return {
      ...order,
      vendorOrders: this.state.vendorOrders
        .filter((vo) => vo.orderId === order.id)
        .map((vo) => this.hydrateVendorOrder(vo)),
    };
  }

  async createOrderWithSplits(data: {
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
  }): Promise<DbOrderRecord> {
    const now = new Date();
    const order: InternalOrderRow = {
      id: `ord_${crypto.randomUUID()}`,
      buyerId: data.buyerId,
      status: 'CONFIRMED',
      totalCents: data.totalCents,
      shippingAddress: data.shippingAddress,
      createdAt: now,
      updatedAt: now,
    };
    this.state.orders.push(order);

    for (const split of data.vendorSplits) {
      const vo: InternalVendorOrderRow = {
        id: `vo_${crypto.randomUUID()}`,
        orderId: order.id,
        sellerId: split.sellerId,
        status: 'CONFIRMED',
        subtotalCents: split.subtotalCents,
        createdAt: now,
        updatedAt: now,
      };
      this.state.vendorOrders.push(vo);

      for (const item of split.items) {
        this.state.orderItems.push({
          id: `oi_${crypto.randomUUID()}`,
          vendorOrderId: vo.id,
          ...item,
        });
      }
    }

    return this.hydrateOrder(order);
  }

  async listBuyerOrders(buyerId: string): Promise<DbOrderRecord[]> {
    return this.state.orders
      .filter((o) => o.buyerId === buyerId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((o) => this.hydrateOrder(o));
  }

  async findOrderById(orderId: string): Promise<DbOrderRecord | null> {
    const order = this.state.orders.find((o) => o.id === orderId);
    return order ? this.hydrateOrder(order) : null;
  }

  async listSellerVendorOrders(sellerId: string): Promise<DbVendorOrderRecord[]> {
    return this.state.vendorOrders
      .filter((vo) => vo.sellerId === sellerId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((vo) => this.hydrateVendorOrder(vo));
  }

  async findVendorOrderById(vendorOrderId: string): Promise<DbVendorOrderRecord | null> {
    const vo = this.state.vendorOrders.find((v) => v.id === vendorOrderId);
    return vo ? this.hydrateVendorOrder(vo) : null;
  }

  async updateVendorOrderStatus(
    vendorOrderId: string,
    status: VendorOrderStatus,
  ): Promise<DbVendorOrderRecord> {
    const vo = this.state.vendorOrders.find((v) => v.id === vendorOrderId);
    if (!vo) throw new Error('Vendor order not found');
    vo.status = status;
    vo.updatedAt = new Date();

    const siblings = this.state.vendorOrders.filter((v) => v.orderId === vo.orderId);
    const parent = this.state.orders.find((o) => o.id === vo.orderId)!;
    if (siblings.every((s) => s.status === 'CANCELLED')) {
      parent.status = 'CANCELLED';
    } else if (siblings.every((s) => s.status === 'DELIVERED')) {
      parent.status = 'FULFILLED';
    } else if (siblings.some((s) => s.status === 'SHIPPED' || s.status === 'DELIVERED')) {
      parent.status = 'PARTIALLY_FULFILLED';
    } else {
      parent.status = 'CONFIRMED';
    }
    parent.updatedAt = new Date();

    return this.hydrateVendorOrder(vo);
  }

  async commitVariantStockAtomic(
    variantId: string,
    quantity: number,
  ): Promise<DbProductVariantRecord | null> {
    const variant = this.state.variants.find((v) => v.id === variantId);
    if (!variant || variant.stock < quantity || variant.reservedStock < quantity) {
      return null;
    }
    variant.stock -= quantity;
    variant.reservedStock -= quantity;
    variant.version += 1;
    variant.updatedAt = new Date();
    return { ...variant };
  }

  async releaseVariantStockAtomic(
    variantId: string,
    quantity: number,
  ): Promise<DbProductVariantRecord | null> {
    const variant = this.state.variants.find((v) => v.id === variantId);
    if (!variant) return null;
    variant.reservedStock = Math.max(0, variant.reservedStock - quantity);
    variant.version += 1;
    variant.updatedAt = new Date();
    return { ...variant };
  }

  async cancelOrderAndVendorOrders(orderId: string): Promise<void> {
    const order = this.state.orders.find((o) => o.id === orderId);
    if (order) {
      order.status = 'CANCELLED';
      order.updatedAt = new Date();
    }
    for (const vo of this.state.vendorOrders) {
      if (vo.orderId === orderId) {
        vo.status = 'CANCELLED';
        vo.updatedAt = new Date();
      }
    }
  }

  async findPaymentIntentByOrderId(orderId: string): Promise<DbPaymentIntentRecord | null> {
    return this.state.paymentIntents.find((pi) => pi.orderId === orderId) ?? null;
  }

  async findPaymentIntentById(id: string): Promise<DbPaymentIntentRecord | null> {
    return this.state.paymentIntents.find((pi) => pi.id === id) ?? null;
  }

  async createPaymentIntent(data: {
    orderId: string;
    buyerId: string;
    amountCents: number;
    provider: string;
    providerRef: string;
  }): Promise<DbPaymentIntentRecord> {
    const now = new Date();
    const record: DbPaymentIntentRecord = {
      id: `pi_${crypto.randomUUID()}`,
      orderId: data.orderId,
      buyerId: data.buyerId,
      amountCents: data.amountCents,
      currency: 'USD',
      provider: data.provider,
      providerRef: data.providerRef,
      status: 'REQUIRES_PAYMENT',
      failureReason: null,
      createdAt: now,
      updatedAt: now,
    };
    this.state.paymentIntents.push(record);
    return record;
  }

  async updatePaymentIntentStatus(
    id: string,
    status: PaymentStatus,
    failureReason?: string,
  ): Promise<DbPaymentIntentRecord> {
    const intent = this.state.paymentIntents.find((pi) => pi.id === id);
    if (!intent) throw new Error('Payment intent not found');
    intent.status = status;
    if (failureReason !== undefined) intent.failureReason = failureReason;
    intent.updatedAt = new Date();
    return intent;
  }

  async findWebhookEvent(provider: string, eventId: string): Promise<DbWebhookEventRecord | null> {
    return (
      this.state.webhookEvents.find((we) => we.provider === provider && we.eventId === eventId) ??
      null
    );
  }

  async createWebhookEvent(data: {
    provider: string;
    eventId: string;
    eventType: string;
    payload: unknown;
  }): Promise<DbWebhookEventRecord> {
    const record: DbWebhookEventRecord = {
      id: `we_${crypto.randomUUID()}`,
      provider: data.provider,
      eventId: data.eventId,
      eventType: data.eventType,
      payload: data.payload,
      processedAt: new Date(),
    };
    this.state.webhookEvents.push(record);
    return record;
  }

  async createSellerPayout(data: {
    vendorOrderId: string;
    sellerId: string;
    grossCents: number;
    platformFeeCents: number;
    netCents: number;
  }): Promise<DbSellerPayoutRecord> {
    const seller = this.state.sellers.find((s) => s.id === data.sellerId)!;
    const now = new Date();
    const record: DbSellerPayoutRecord = {
      id: `pay_${crypto.randomUUID()}`,
      vendorOrderId: data.vendorOrderId,
      sellerId: data.sellerId,
      sellerStoreName: seller.storeName,
      grossCents: data.grossCents,
      platformFeeCents: data.platformFeeCents,
      netCents: data.netCents,
      status: 'PENDING',
      paidAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.state.payouts.push(record);
    return record;
  }

  async listSellerPayouts(sellerId: string): Promise<DbSellerPayoutRecord[]> {
    return this.state.payouts
      .filter((p) => p.sellerId === sellerId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async listAllPayouts(status?: PayoutStatus): Promise<DbSellerPayoutRecord[]> {
    const filtered = status
      ? this.state.payouts.filter((p) => p.status === status)
      : [...this.state.payouts];
    return filtered.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async findSellerPayoutById(id: string): Promise<DbSellerPayoutRecord | null> {
    return this.state.payouts.find((p) => p.id === id) ?? null;
  }

  async markSellerPayoutPaid(id: string): Promise<DbSellerPayoutRecord> {
    const payout = this.state.payouts.find((p) => p.id === id);
    if (!payout) throw new Error('Payout not found');
    payout.status = 'PAID';
    payout.paidAt = new Date();
    payout.updatedAt = new Date();
    return payout;
  }

  async hasBuyerPurchasedProduct(buyerId: string, productId: string): Promise<boolean> {
    const productVariantIds = new Set(
      this.state.variants.filter((v) => v.productId === productId).map((v) => v.id),
    );
    for (const order of this.state.orders) {
      if (order.buyerId !== buyerId || order.status === 'CANCELLED') continue;
      for (const vo of this.state.vendorOrders) {
        if (vo.orderId !== order.id || vo.status === 'CANCELLED') continue;
        const matched = this.state.orderItems.some(
          (oi) => oi.vendorOrderId === vo.id && productVariantIds.has(oi.variantId),
        );
        if (matched) return true;
      }
    }
    return false;
  }

  async createReview(data: {
    productId: string;
    buyerId: string;
    rating: number;
    title: string;
    comment: string;
    verifiedPurchase: boolean;
  }): Promise<DbReviewRecord> {
    const buyer = this.state.users.find((u) => u.id === data.buyerId);
    const now = new Date();
    const record: DbReviewRecord = {
      id: `rev_${crypto.randomUUID()}`,
      productId: data.productId,
      buyerId: data.buyerId,
      buyerName: buyer?.fullName ?? 'Buyer',
      rating: data.rating,
      title: data.title,
      comment: data.comment,
      verifiedPurchase: data.verifiedPurchase,
      status: 'PUBLISHED',
      createdAt: now,
      updatedAt: now,
    };
    this.state.reviews.push(record);
    return record;
  }

  async findReviewById(id: string): Promise<DbReviewRecord | null> {
    return this.state.reviews.find((r) => r.id === id) ?? null;
  }

  async findReviewByProductAndBuyer(
    productId: string,
    buyerId: string,
  ): Promise<DbReviewRecord | null> {
    return (
      this.state.reviews.find((r) => r.productId === productId && r.buyerId === buyerId) ?? null
    );
  }

  async updateReview(
    id: string,
    data: { rating?: number; title?: string; comment?: string },
  ): Promise<DbReviewRecord> {
    const review = this.state.reviews.find((r) => r.id === id);
    if (!review) throw new Error('Review not found');
    if (data.rating !== undefined) review.rating = data.rating;
    if (data.title !== undefined) review.title = data.title;
    if (data.comment !== undefined) review.comment = data.comment;
    review.updatedAt = new Date();
    return review;
  }

  async deleteReview(id: string): Promise<void> {
    this.state.reviews = this.state.reviews.filter((r) => r.id !== id);
  }

  async listProductReviews(productId: string, includeHidden = false): Promise<DbReviewRecord[]> {
    return this.state.reviews
      .filter((r) => r.productId === productId && (includeHidden || r.status === 'PUBLISHED'))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async moderateReviewStatus(id: string, status: ReviewStatus): Promise<DbReviewRecord> {
    const review = this.state.reviews.find((r) => r.id === id);
    if (!review) throw new Error('Review not found');
    review.status = status;
    review.updatedAt = new Date();
    return review;
  }

  async createAiProposal(data: {
    requestedByUserId: string;
    threadId: string;
    prompt: string;
    intent: string;
    actionType: string;
    targetId: string | null;
    rationale: string;
    parameters: Record<string, unknown>;
  }): Promise<DbAiProposalRecord> {
    const now = new Date();
    const record: DbAiProposalRecord = {
      id: `aip_${crypto.randomUUID()}`,
      ...data,
      status: 'PENDING_APPROVAL',
      reviewedByUserId: null,
      reviewNote: null,
      reviewedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.state.aiProposals.push(record);
    return record;
  }

  async findAiProposalById(id: string): Promise<DbAiProposalRecord | null> {
    return this.state.aiProposals.find((ap) => ap.id === id) ?? null;
  }

  async listAiProposals(requestedByUserId?: string): Promise<DbAiProposalRecord[]> {
    const rows = requestedByUserId
      ? this.state.aiProposals.filter((ap) => ap.requestedByUserId === requestedByUserId)
      : [...this.state.aiProposals];
    return rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async decideAiProposal(
    id: string,
    data: {
      status: Extract<AiProposalStatus, 'APPROVED' | 'REJECTED'>;
      reviewedByUserId: string;
      reviewNote?: string;
    },
  ): Promise<DbAiProposalRecord> {
    const proposal = this.state.aiProposals.find((ap) => ap.id === id);
    if (!proposal) throw new Error('Proposal not found');
    proposal.status = data.status;
    proposal.reviewedByUserId = data.reviewedByUserId;
    proposal.reviewNote = data.reviewNote ?? null;
    proposal.reviewedAt = new Date();
    proposal.updatedAt = new Date();
    return proposal;
  }

  async createAuditLog(data: {
    actorUserId: string;
    action: string;
    entityType: string;
    entityId: string;
    metadata: Record<string, unknown>;
  }): Promise<DbAuditLogRecord> {
    const record: DbAuditLogRecord = {
      id: `aud_${crypto.randomUUID()}`,
      ...data,
      createdAt: new Date(),
    };
    this.state.auditLogs.push(record);
    return record;
  }

  async listAuditLogs(limit = 50): Promise<DbAuditLogRecord[]> {
    return [...this.state.auditLogs]
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit);
  }

  async getSellerAnalytics(sellerId: string): Promise<SellerAnalytics | null> {
    const seller = this.state.sellers.find((s) => s.id === sellerId);
    if (!seller) return null;

    const products = this.state.products.filter((p) => p.sellerId === sellerId);
    const productIds = new Set(products.map((p) => p.id));
    const variants = this.state.variants.filter((v) => productIds.has(v.productId));

    const lowStockVariants = variants
      .map((v) => {
        const prod = products.find((p) => p.id === v.productId)!;
        return {
          variantId: v.id,
          productId: v.productId,
          productTitle: prod.title,
          sku: v.sku,
          availableStock: Math.max(0, v.stock - v.reservedStock),
        };
      })
      .filter((v) => v.availableStock <= 5);

    const vendorOrders = this.state.vendorOrders.filter((vo) => vo.sellerId === sellerId);
    const activeVendorOrders = vendorOrders.filter((vo) => vo.status !== 'CANCELLED');
    const payouts = this.state.payouts.filter((p) => p.sellerId === sellerId);
    const reviews = this.state.reviews.filter(
      (r) => r.status === 'PUBLISHED' && productIds.has(r.productId),
    );
    const ratingSum = reviews.reduce((s, r) => s + r.rating, 0);

    return {
      sellerId: seller.id,
      storeName: seller.storeName,
      totalProducts: products.length,
      activeProducts: products.filter((p) => p.status === 'ACTIVE').length,
      totalVendorOrders: vendorOrders.length,
      deliveredOrders: vendorOrders.filter((vo) => vo.status === 'DELIVERED').length,
      grossRevenueCents: activeVendorOrders.reduce((s, vo) => s + vo.subtotalCents, 0),
      netPayoutCents: payouts.reduce((s, p) => s + p.netCents, 0),
      pendingPayoutCents: payouts
        .filter((p) => p.status === 'PENDING')
        .reduce((s, p) => s + p.netCents, 0),
      totalReviews: reviews.length,
      averageRating: reviews.length > 0 ? Number((ratingSum / reviews.length).toFixed(2)) : 0,
      lowStockVariants,
    };
  }

  async getAdminAnalytics(): Promise<AdminAnalytics> {
    const approvedSellerIds = new Set(
      this.state.sellers.filter((s) => s.status === 'APPROVED').map((s) => s.id),
    );
    const activeOrders = this.state.orders.filter((o) => o.status !== 'CANCELLED');

    return {
      totalUsers: this.state.users.length,
      sellers: {
        pending: this.state.sellers.filter((s) => s.status === 'PENDING').length,
        approved: approvedSellerIds.size,
        suspended: this.state.sellers.filter((s) => s.status === 'SUSPENDED').length,
      },
      totalActiveProducts: this.state.products.filter(
        (p) => p.status === 'ACTIVE' && approvedSellerIds.has(p.sellerId),
      ).length,
      totalOrders: activeOrders.length,
      gmvCents: activeOrders.reduce((s, o) => s + o.totalCents, 0),
      platformFeeRevenueCents: this.state.payouts.reduce((s, p) => s + p.platformFeeCents, 0),
      pendingAiProposals: this.state.aiProposals.filter((ap) => ap.status === 'PENDING_APPROVAL')
        .length,
    };
  }

  async createDispute(data: {
    vendorOrderId: string;
    orderId: string;
    buyerId: string;
    sellerId: string;
    reason: DisputeReason;
    description: string;
    refundAmountCents: number;
  }): Promise<DbDisputeRecord> {
    const now = new Date();
    const record: DbDisputeRecord = {
      id: `dsp_${crypto.randomUUID()}`,
      ...data,
      status: 'OPEN',
      resolutionNote: null,
      resolvedByUserId: null,
      resolvedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.state.disputes.push(record);
    return record;
  }

  async findDisputeById(id: string): Promise<DbDisputeRecord | null> {
    return this.state.disputes.find((d) => d.id === id) ?? null;
  }

  async findDisputeByVendorOrderId(vendorOrderId: string): Promise<DbDisputeRecord | null> {
    return this.state.disputes.find((d) => d.vendorOrderId === vendorOrderId) ?? null;
  }

  async listDisputes(filter?: { buyerId?: string; sellerId?: string }): Promise<DbDisputeRecord[]> {
    return this.state.disputes
      .filter((d) => {
        if (filter?.buyerId && d.buyerId !== filter.buyerId) return false;
        if (filter?.sellerId && d.sellerId !== filter.sellerId) return false;
        return true;
      })
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async resolveDispute(
    id: string,
    data: {
      status: Extract<DisputeStatus, 'APPROVED_REFUND' | 'REJECTED'>;
      resolvedByUserId: string;
      resolutionNote: string;
    },
  ): Promise<DbDisputeRecord> {
    const dispute = this.state.disputes.find((d) => d.id === id);
    if (!dispute) throw new Error('Dispute not found');
    dispute.status = data.status;
    dispute.resolvedByUserId = data.resolvedByUserId;
    dispute.resolutionNote = data.resolutionNote;
    dispute.resolvedAt = new Date();
    dispute.updatedAt = new Date();
    return dispute;
  }
}
