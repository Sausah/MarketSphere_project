import {
  AdminAnalyticsSchema,
  AiActionProposalSchema,
  AskAssistantResponseSchema,
  AuditLogSchema,
  AuthResponseSchema,
  AuthUserSchema,
  CartSchema,
  CategorySchema,
  DisputeSchema,
  OrderDetailSchema,
  PaginatedCatalogSchema,
  PaymentIntentSchema,
  ProductDetailSchema,
  ProductReviewSchema,
  ProductReviewsResponseSchema,
  ProductVariantSchema,
  SellerAnalyticsSchema,
  SellerPayoutSchema,
  SellerProfileSchema,
  SemanticSearchResponseSchema,
  VendorOrderSchema,
  type AddCartItemInput,
  type AdminAnalytics,
  type AiActionProposal,
  type AskAssistantInput,
  type AskAssistantResponse,
  type AuditLogEntry,
  type AuthResponse,
  type AuthUser,
  type Cart,
  type CatalogQuery,
  type Category,
  type CheckoutInput,
  type CreateCategoryInput,
  type CreateProductInput,
  type CreateReviewInput,
  type Dispute,
  type LoginInput,
  type OnboardSellerInput,
  type OpenDisputeInput,
  type OrderDetail,
  type PaginatedCatalog,
  type PaymentIntent,
  type PayoutStatus,
  type ProductDetail,
  type ProductReview,
  type ProductReviewsResponse,
  type ProductVariant,
  type RegisterInput,
  type ResolveDisputeInput,
  type ReviewStatus,
  type SellerAnalytics,
  type SellerPayout,
  type SellerProfile,
  type SellerStatus,
  type SemanticSearchResponse,
  type UpdateProductInput,
  type UpdateSellerInput,
  type UpdateSellerStatusInput,
  type VendorOrder,
  type VendorOrderStatus,
} from '@marketsphere/shared';
import { z } from 'zod';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

export class ApiClientError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code = 'API_ERROR',
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

export async function apiFetch<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    accessToken?: string;
    headers?: Record<string, string>;
    schema?: z.ZodType<T>;
  } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...options.headers,
  };
  if (options.accessToken) {
    headers.Authorization = `Bearer ${options.accessToken}`;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: options.method ?? 'GET',
    headers,
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const payload = (await response.json().catch(() => ({}))) as {
    error?: { message?: string; code?: string };
  };

  if (!response.ok) {
    throw new ApiClientError(
      payload.error?.message ?? `Request failed with status ${response.status}`,
      response.status,
      payload.error?.code ?? 'API_ERROR',
    );
  }

  return options.schema ? options.schema.parse(payload) : (payload as T);
}

export function registerUser(input: RegisterInput): Promise<AuthResponse> {
  return apiFetch('/api/v1/auth/register', {
    method: 'POST',
    body: input,
    schema: AuthResponseSchema,
  });
}

export function loginUser(input: LoginInput): Promise<AuthResponse> {
  return apiFetch('/api/v1/auth/login', {
    method: 'POST',
    body: input,
    schema: AuthResponseSchema,
  });
}

export function logoutUser(refreshToken: string): Promise<void> {
  return apiFetch('/api/v1/auth/logout', {
    method: 'POST',
    body: { refreshToken },
  });
}

export function fetchCurrentUser(accessToken: string): Promise<{ user: AuthUser }> {
  return apiFetch('/api/v1/auth/me', {
    accessToken,
    schema: z.object({ user: AuthUserSchema }),
  });
}

export function onboardSeller(
  accessToken: string,
  input: OnboardSellerInput,
): Promise<{ seller: SellerProfile }> {
  return apiFetch('/api/v1/sellers/onboard', {
    method: 'POST',
    accessToken,
    body: input,
    schema: z.object({ seller: SellerProfileSchema }),
  });
}

export function fetchMySeller(accessToken: string): Promise<{ seller: SellerProfile }> {
  return apiFetch('/api/v1/sellers/me', {
    accessToken,
    schema: z.object({ seller: SellerProfileSchema }),
  });
}

export function updateMySeller(
  accessToken: string,
  input: UpdateSellerInput,
): Promise<{ seller: SellerProfile }> {
  return apiFetch('/api/v1/sellers/me', {
    method: 'PATCH',
    accessToken,
    body: input,
    schema: z.object({ seller: SellerProfileSchema }),
  });
}

export function listAdminSellers(
  accessToken: string,
  status?: SellerStatus,
): Promise<{ sellers: SellerProfile[] }> {
  const query = status ? `?status=${encodeURIComponent(status)}` : '';
  return apiFetch(`/api/v1/admin/sellers${query}`, {
    accessToken,
    schema: z.object({ sellers: z.array(SellerProfileSchema) }),
  });
}

export function updateAdminSellerStatus(
  accessToken: string,
  sellerId: string,
  input: UpdateSellerStatusInput,
): Promise<{ seller: SellerProfile }> {
  return apiFetch(`/api/v1/admin/sellers/${encodeURIComponent(sellerId)}/status`, {
    method: 'PATCH',
    accessToken,
    body: input,
    schema: z.object({ seller: SellerProfileSchema }),
  });
}

export function formatPriceCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export function listCategories(): Promise<{ categories: Category[] }> {
  return apiFetch('/api/v1/categories', {
    schema: z.object({ categories: z.array(CategorySchema) }),
  });
}

export function createAdminCategory(
  accessToken: string,
  input: CreateCategoryInput,
): Promise<{ category: Category }> {
  return apiFetch('/api/v1/admin/categories', {
    method: 'POST',
    accessToken,
    body: input,
    schema: z.object({ category: CategorySchema }),
  });
}

export function listCatalog(query: Partial<CatalogQuery> = {}): Promise<PaginatedCatalog> {
  const params = new URLSearchParams();
  if (query.search) params.set('search', query.search);
  if (query.categorySlug) params.set('categorySlug', query.categorySlug);
  if (query.page) params.set('page', String(query.page));
  if (query.limit) params.set('limit', String(query.limit));
  const qs = params.toString();

  return apiFetch(`/api/v1/catalog${qs ? `?${qs}` : ''}`, {
    schema: PaginatedCatalogSchema,
  });
}

export function getCatalogProduct(slug: string): Promise<{ product: ProductDetail }> {
  return apiFetch(`/api/v1/catalog/${encodeURIComponent(slug)}`, {
    schema: z.object({ product: ProductDetailSchema }),
  });
}

export function listSellerProducts(accessToken: string): Promise<{ products: ProductDetail[] }> {
  return apiFetch('/api/v1/seller/products', {
    accessToken,
    schema: z.object({ products: z.array(ProductDetailSchema) }),
  });
}

export function createSellerProduct(
  accessToken: string,
  input: CreateProductInput,
): Promise<{ product: ProductDetail }> {
  return apiFetch('/api/v1/seller/products', {
    method: 'POST',
    accessToken,
    body: input,
    schema: z.object({ product: ProductDetailSchema }),
  });
}

export function updateSellerProduct(
  accessToken: string,
  productId: string,
  input: UpdateProductInput,
): Promise<{ product: ProductDetail }> {
  return apiFetch(`/api/v1/seller/products/${encodeURIComponent(productId)}`, {
    method: 'PATCH',
    accessToken,
    body: input,
    schema: z.object({ product: ProductDetailSchema }),
  });
}

export function adjustVariantStock(
  accessToken: string,
  productId: string,
  variantId: string,
  delta: number,
): Promise<{ variant: ProductVariant }> {
  return apiFetch(
    `/api/v1/seller/products/${encodeURIComponent(productId)}/variants/${encodeURIComponent(variantId)}/stock`,
    {
      method: 'PATCH',
      accessToken,
      body: { delta },
      schema: z.object({ variant: ProductVariantSchema }),
    },
  );
}

export function getCart(accessToken: string): Promise<{ cart: Cart }> {
  return apiFetch('/api/v1/cart', {
    accessToken,
    schema: z.object({ cart: CartSchema }),
  });
}

export function addCartItem(accessToken: string, input: AddCartItemInput): Promise<{ cart: Cart }> {
  return apiFetch('/api/v1/cart/items', {
    method: 'POST',
    accessToken,
    body: input,
    schema: z.object({ cart: CartSchema }),
  });
}

export function updateCartItem(
  accessToken: string,
  itemId: string,
  quantity: number,
): Promise<{ cart: Cart }> {
  return apiFetch(`/api/v1/cart/items/${encodeURIComponent(itemId)}`, {
    method: 'PATCH',
    accessToken,
    body: { quantity },
    schema: z.object({ cart: CartSchema }),
  });
}

export function removeCartItem(accessToken: string, itemId: string): Promise<{ cart: Cart }> {
  return apiFetch(`/api/v1/cart/items/${encodeURIComponent(itemId)}`, {
    method: 'DELETE',
    accessToken,
    schema: z.object({ cart: CartSchema }),
  });
}

export function checkoutOrder(
  accessToken: string,
  idempotencyKey: string,
  input: CheckoutInput,
): Promise<{ order: OrderDetail }> {
  return apiFetch('/api/v1/orders/checkout', {
    method: 'POST',
    accessToken,
    headers: { 'Idempotency-Key': idempotencyKey },
    body: input,
    schema: z.object({ order: OrderDetailSchema }),
  });
}

export function listBuyerOrders(accessToken: string): Promise<{ orders: OrderDetail[] }> {
  return apiFetch('/api/v1/orders', {
    accessToken,
    schema: z.object({ orders: z.array(OrderDetailSchema) }),
  });
}

export function listSellerOrders(accessToken: string): Promise<{ vendorOrders: VendorOrder[] }> {
  return apiFetch('/api/v1/seller/orders', {
    accessToken,
    schema: z.object({ vendorOrders: z.array(VendorOrderSchema) }),
  });
}

export function updateVendorOrderStatus(
  accessToken: string,
  vendorOrderId: string,
  status: Exclude<VendorOrderStatus, 'PENDING'>,
): Promise<{ vendorOrder: VendorOrder }> {
  return apiFetch(`/api/v1/seller/orders/${encodeURIComponent(vendorOrderId)}/status`, {
    method: 'PATCH',
    accessToken,
    body: { status },
    schema: z.object({ vendorOrder: VendorOrderSchema }),
  });
}

export function createPaymentIntent(
  accessToken: string,
  orderId: string,
): Promise<{ paymentIntent: PaymentIntent }> {
  return apiFetch('/api/v1/payments/intents', {
    method: 'POST',
    accessToken,
    body: { orderId },
    schema: z.object({ paymentIntent: PaymentIntentSchema }),
  });
}

export function getOrderPayment(
  accessToken: string,
  orderId: string,
): Promise<{ paymentIntent: PaymentIntent }> {
  return apiFetch(`/api/v1/payments/orders/${encodeURIComponent(orderId)}`, {
    accessToken,
    schema: z.object({ paymentIntent: PaymentIntentSchema }),
  });
}

export function simulateSandboxPayment(
  accessToken: string,
  paymentIntentId: string,
  outcome: 'succeeded' | 'failed',
): Promise<{ paymentIntent: PaymentIntent }> {
  return apiFetch(`/api/v1/sandbox/payments/${encodeURIComponent(paymentIntentId)}/simulate`, {
    method: 'POST',
    accessToken,
    body: { outcome },
    schema: z.object({ paymentIntent: PaymentIntentSchema }),
  });
}

export function listSellerPayouts(accessToken: string): Promise<{ payouts: SellerPayout[] }> {
  return apiFetch('/api/v1/seller/payouts', {
    accessToken,
    schema: z.object({ payouts: z.array(SellerPayoutSchema) }),
  });
}

export function listAdminPayouts(
  accessToken: string,
  status?: PayoutStatus,
): Promise<{ payouts: SellerPayout[] }> {
  const qs = status ? `?status=${encodeURIComponent(status)}` : '';
  return apiFetch(`/api/v1/admin/payouts${qs}`, {
    accessToken,
    schema: z.object({ payouts: z.array(SellerPayoutSchema) }),
  });
}

export function settleAdminPayout(
  accessToken: string,
  payoutId: string,
): Promise<{ payout: SellerPayout }> {
  return apiFetch(`/api/v1/admin/payouts/${encodeURIComponent(payoutId)}/settle`, {
    method: 'PATCH',
    accessToken,
    schema: z.object({ payout: SellerPayoutSchema }),
  });
}

export function getProductReviews(slug: string): Promise<ProductReviewsResponse> {
  return apiFetch(`/api/v1/catalog/${encodeURIComponent(slug)}/reviews`, {
    schema: ProductReviewsResponseSchema,
  });
}

export function createProductReview(
  accessToken: string,
  productId: string,
  input: CreateReviewInput,
): Promise<{ review: ProductReview }> {
  return apiFetch(`/api/v1/products/${encodeURIComponent(productId)}/reviews`, {
    method: 'POST',
    accessToken,
    body: input,
    schema: z.object({ review: ProductReviewSchema }),
  });
}

export function moderateReviewStatus(
  accessToken: string,
  reviewId: string,
  status: ReviewStatus,
): Promise<{ review: ProductReview }> {
  return apiFetch(`/api/v1/admin/reviews/${encodeURIComponent(reviewId)}/status`, {
    method: 'PATCH',
    accessToken,
    body: { status },
    schema: z.object({ review: ProductReviewSchema }),
  });
}

export function semanticSearchCatalog(query: string, limit = 12): Promise<SemanticSearchResponse> {
  return apiFetch(
    `/api/v1/search/semantic?q=${encodeURIComponent(query)}&limit=${encodeURIComponent(String(limit))}`,
    {
      schema: SemanticSearchResponseSchema,
    },
  );
}

export function askAssistant(
  accessToken: string,
  input: AskAssistantInput,
): Promise<AskAssistantResponse> {
  return apiFetch('/api/v1/assistant/ask', {
    method: 'POST',
    accessToken,
    body: input,
    schema: AskAssistantResponseSchema,
  });
}

export function listAssistantProposals(
  accessToken: string,
): Promise<{ proposals: AiActionProposal[] }> {
  return apiFetch('/api/v1/assistant/proposals', {
    accessToken,
    schema: z.object({ proposals: z.array(AiActionProposalSchema) }),
  });
}

export function decideAssistantProposal(
  accessToken: string,
  proposalId: string,
  decision: 'APPROVED' | 'REJECTED',
  reviewNote?: string,
): Promise<{ proposal: AiActionProposal }> {
  return apiFetch(`/api/v1/admin/assistant/proposals/${encodeURIComponent(proposalId)}/decision`, {
    method: 'POST',
    accessToken,
    body: { decision, ...(reviewNote ? { reviewNote } : {}) },
    schema: z.object({ proposal: AiActionProposalSchema }),
  });
}

export function getSellerAnalytics(accessToken: string): Promise<{ analytics: SellerAnalytics }> {
  return apiFetch('/api/v1/seller/analytics', {
    accessToken,
    schema: z.object({ analytics: SellerAnalyticsSchema }),
  });
}

export function getAdminAnalytics(accessToken: string): Promise<{ analytics: AdminAnalytics }> {
  return apiFetch('/api/v1/admin/analytics', {
    accessToken,
    schema: z.object({ analytics: AdminAnalyticsSchema }),
  });
}

export function listAdminAuditLogs(
  accessToken: string,
  limit = 25,
): Promise<{ auditLogs: AuditLogEntry[] }> {
  return apiFetch(`/api/v1/admin/audit-logs?limit=${encodeURIComponent(String(limit))}`, {
    accessToken,
    schema: z.object({ auditLogs: z.array(AuditLogSchema) }),
  });
}

export function openDispute(
  accessToken: string,
  input: OpenDisputeInput,
): Promise<{ dispute: Dispute }> {
  return apiFetch('/api/v1/disputes', {
    method: 'POST',
    accessToken,
    body: input,
    schema: z.object({ dispute: DisputeSchema }),
  });
}

export function listDisputes(accessToken: string): Promise<{ disputes: Dispute[] }> {
  return apiFetch('/api/v1/disputes', {
    accessToken,
    schema: z.object({ disputes: z.array(DisputeSchema) }),
  });
}

export function resolveDispute(
  accessToken: string,
  disputeId: string,
  input: ResolveDisputeInput,
): Promise<{ dispute: Dispute }> {
  return apiFetch(`/api/v1/admin/disputes/${encodeURIComponent(disputeId)}/resolve`, {
    method: 'POST',
    accessToken,
    body: input,
    schema: z.object({ dispute: DisputeSchema }),
  });
}
