import { describe, expect, it } from 'vitest';
import {
  AddCartItemSchema,
  AdjustStockSchema,
  AdminAnalyticsSchema,
  AppError,
  AskAssistantSchema,
  AuditLogSchema,
  CheckoutSchema,
  ConflictError,
  CreateCategorySchema,
  CreatePaymentIntentSchema,
  CreateProductSchema,
  CreateReviewSchema,
  ForbiddenError,
  HealthCheckResponseSchema,
  ModerateReviewSchema,
  NotFoundError,
  OnboardSellerSchema,
  OpenDisputeSchema,
  PaymentWebhookEventSchema,
  RegisterSchema,
  ResolveDisputeSchema,
  ReviewAiProposalSchema,
  SemanticSearchQuerySchema,
  UnauthorizedError,
  UpdateSellerStatusSchema,
  UpdateVendorOrderStatusSchema,
  ValidationError,
} from './index.js';

describe('@marketsphere/shared', () => {
  it('validates health response schema', () => {
    const parsed = HealthCheckResponseSchema.parse({
      status: 'ok',
      service: 'api',
      version: '0.1.0',
      environment: 'test',
      timestamp: new Date().toISOString(),
      uptimeSeconds: 1.5,
    });
    expect(parsed.status).toBe('ok');
  });

  it('constructs typed AppError subclasses with expected HTTP statuses', () => {
    expect(new AppError('boom').statusCode).toBe(500);
    expect(new ValidationError('bad input').statusCode).toBe(400);
    expect(new UnauthorizedError().statusCode).toBe(401);
    expect(new ForbiddenError().statusCode).toBe(403);
    expect(new NotFoundError().statusCode).toBe(404);
    expect(new ConflictError().statusCode).toBe(409);
  });

  it('rejects self-registration as ADMIN and enforces password length', () => {
    const valid = RegisterSchema.parse({
      email: 'buyer@example.com',
      password: 'Password123!',
      fullName: 'Test Buyer',
    });
    expect(valid.role).toBe('BUYER');

    expect(() =>
      RegisterSchema.parse({
        email: 'admin@example.com',
        password: 'Password123!',
        fullName: 'Bad Admin',
        role: 'ADMIN',
      }),
    ).toThrow();

    expect(() =>
      RegisterSchema.parse({
        email: 'buyer@example.com',
        password: 'short',
        fullName: 'Test Buyer',
      }),
    ).toThrow();
  });

  it('validates seller onboarding slug format and admin status transitions', () => {
    const seller = OnboardSellerSchema.parse({
      storeName: 'Orion Gear',
      slug: 'orion-gear',
      description: 'Outdoor equipment',
    });
    expect(seller.slug).toBe('orion-gear');

    expect(() =>
      OnboardSellerSchema.parse({
        storeName: 'Invalid Store',
        slug: 'Invalid Slug!',
      }),
    ).toThrow();

    expect(UpdateSellerStatusSchema.parse({ status: 'APPROVED' }).status).toBe('APPROVED');
    expect(() => UpdateSellerStatusSchema.parse({ status: 'PENDING' })).toThrow();
  });

  it('validates catalog categories, products with variants, and stock delta', () => {
    const category = CreateCategorySchema.parse({
      name: 'Audio & Studio',
      slug: 'audio-studio',
    });
    expect(category.slug).toBe('audio-studio');

    const product = CreateProductSchema.parse({
      title: 'Studio Headphones',
      slug: 'studio-headphones',
      categoryId: 'cat_1',
      status: 'ACTIVE',
      variants: [{ sku: 'HEAD-BLK-01', title: 'Matte Black', priceCents: 14900, stock: 25 }],
    });
    expect(product.variants).toHaveLength(1);

    expect(() =>
      CreateProductSchema.parse({
        title: 'No Variants',
        slug: 'no-variants',
        categoryId: 'cat_1',
        variants: [],
      }),
    ).toThrow();

    expect(() => AdjustStockSchema.parse({ delta: 0 })).toThrow();
    expect(AdjustStockSchema.parse({ delta: -3 }).delta).toBe(-3);
  });

  it('validates cart item, checkout shipping address, and vendor order status schemas', () => {
    expect(AddCartItemSchema.parse({ variantId: 'var_1', quantity: 2 }).quantity).toBe(2);
    expect(() => AddCartItemSchema.parse({ variantId: 'var_1', quantity: 0 })).toThrow();

    const checkout = CheckoutSchema.parse({
      shippingAddress: {
        fullName: 'Aarav Mehta',
        line1: '100 Market Street',
        city: 'San Francisco',
        postalCode: '94105',
        country: 'US',
      },
      idempotencyKey: 'checkout-key-0001',
    });
    expect(checkout.shippingAddress.city).toBe('San Francisco');

    expect(UpdateVendorOrderStatusSchema.parse({ status: 'SHIPPED' }).status).toBe('SHIPPED');
  });

  it('validates payment intent creation and webhook event schemas', () => {
    expect(CreatePaymentIntentSchema.parse({ orderId: 'ord_1' }).orderId).toBe('ord_1');
    const webhook = PaymentWebhookEventSchema.parse({
      eventId: 'evt_123',
      type: 'payment.succeeded',
      data: { paymentIntentId: 'pi_123' },
    });
    expect(webhook.type).toBe('payment.succeeded');
  });

  it('validates product review creation and moderation schemas', () => {
    const review = CreateReviewSchema.parse({
      rating: 5,
      title: 'Great sound',
      comment: 'Crystal clear audio and sturdy build.',
    });
    expect(review.rating).toBe(5);
    expect(() =>
      CreateReviewSchema.parse({ rating: 6, title: 'Too high', comment: 'Invalid rating' }),
    ).toThrow();
    expect(ModerateReviewSchema.parse({ status: 'HIDDEN' }).status).toBe('HIDDEN');
  });

  it('validates semantic search query parameters', () => {
    const query = SemanticSearchQuerySchema.parse({ q: 'wireless headphones' });
    expect(query.limit).toBe(10);
    expect(() => SemanticSearchQuerySchema.parse({ q: '   ' })).toThrow();
  });

  it('validates AI assistant prompt and human approval decision schemas', () => {
    expect(AskAssistantSchema.parse({ prompt: 'Refund order ord_1' }).prompt).toBe(
      'Refund order ord_1',
    );
    expect(ReviewAiProposalSchema.parse({ decision: 'APPROVED' }).decision).toBe('APPROVED');
    expect(() => ReviewAiProposalSchema.parse({ decision: 'PENDING' })).toThrow();
  });

  it('validates admin analytics and audit log schemas', () => {
    const analytics = AdminAnalyticsSchema.parse({
      totalUsers: 5,
      sellers: { pending: 1, approved: 2, suspended: 0 },
      totalActiveProducts: 4,
      totalOrders: 3,
      gmvCents: 30000,
      platformFeeRevenueCents: 3000,
      pendingAiProposals: 1,
    });
    expect(analytics.platformFeeRevenueCents).toBe(3000);

    const log = AuditLogSchema.parse({
      id: 'aud_1',
      actorUserId: 'adm_1',
      action: 'SELLER_APPROVED',
      entityType: 'SellerProfile',
      entityId: 'sel_1',
      metadata: { status: 'APPROVED' },
      createdAt: new Date().toISOString(),
    });
    expect(log.action).toBe('SELLER_APPROVED');
  });

  it('validates dispute open and resolution schemas', () => {
    const opened = OpenDisputeSchema.parse({
      vendorOrderId: 'vo_1',
      reason: 'DAMAGED_ITEM',
      description: 'Outer packaging was crushed and item cracked.',
    });
    expect(opened.reason).toBe('DAMAGED_ITEM');

    const resolved = ResolveDisputeSchema.parse({
      decision: 'APPROVED_REFUND',
      resolutionNote: 'Confirmed photo evidence.',
    });
    expect(resolved.decision).toBe('APPROVED_REFUND');
  });
});
