import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  type CreateReviewInput,
  type ProductReview,
  type ProductReviewsResponse,
  type RatingSummary,
  type ReviewStatus,
  type UpdateReviewInput,
} from '@marketsphere/shared';
import type { DbReviewRecord, MarketplaceDb } from '../lib/db.js';
import type { MarketplaceJobQueue } from '../lib/queue.js';
import type { AuthenticatedUser } from '../types/express.js';

function toProductReview(record: DbReviewRecord): ProductReview {
  return {
    id: record.id,
    productId: record.productId,
    buyerId: record.buyerId,
    buyerName: record.buyerName,
    rating: record.rating,
    title: record.title,
    comment: record.comment,
    verifiedPurchase: record.verifiedPurchase,
    status: record.status,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

function buildRatingSummary(reviews: ProductReview[]): RatingSummary {
  const breakdown = { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 };
  let sum = 0;

  for (const review of reviews) {
    sum += review.rating;
    const key = String(review.rating) as keyof typeof breakdown;
    if (key in breakdown) {
      breakdown[key] += 1;
    }
  }

  return {
    averageRating: reviews.length > 0 ? Number((sum / reviews.length).toFixed(2)) : 0,
    totalReviews: reviews.length,
    breakdown,
  };
}

export class ReviewService {
  constructor(
    private readonly db: MarketplaceDb,
    private readonly queue?: MarketplaceJobQueue,
  ) {}

  async createReview(
    buyerId: string,
    productId: string,
    input: CreateReviewInput,
  ): Promise<ProductReview> {
    const product = await this.db.findProductById(productId);
    if (!product || product.status !== 'ACTIVE' || product.sellerStatus !== 'APPROVED') {
      throw new NotFoundError('Product not found');
    }

    const purchased = await this.db.hasBuyerPurchasedProduct(buyerId, productId);
    if (!purchased) {
      throw new ForbiddenError('Only verified purchasers can review this product');
    }

    const existing = await this.db.findReviewByProductAndBuyer(productId, buyerId);
    if (existing) {
      throw new ConflictError('You have already reviewed this product');
    }

    const created = await this.db.createReview({
      productId,
      buyerId,
      rating: input.rating,
      title: input.title,
      comment: input.comment,
      verifiedPurchase: true,
    });

    await this.queue?.enqueue('review.submitted', {
      reviewId: created.id,
      productId,
      buyerId,
      rating: created.rating,
    });

    return toProductReview(created);
  }

  async updateReview(
    actor: AuthenticatedUser,
    reviewId: string,
    input: UpdateReviewInput,
  ): Promise<ProductReview> {
    const review = await this.db.findReviewById(reviewId);
    if (!review) {
      throw new NotFoundError('Review not found');
    }
    if (actor.role !== 'ADMIN' && review.buyerId !== actor.id) {
      throw new ForbiddenError('You can only edit your own reviews');
    }

    const updated = await this.db.updateReview(reviewId, input);
    return toProductReview(updated);
  }

  async deleteReview(actor: AuthenticatedUser, reviewId: string): Promise<void> {
    const review = await this.db.findReviewById(reviewId);
    if (!review) {
      throw new NotFoundError('Review not found');
    }
    if (actor.role !== 'ADMIN' && review.buyerId !== actor.id) {
      throw new ForbiddenError('You can only delete your own reviews');
    }
    await this.db.deleteReview(reviewId);
  }

  async getPublicProductReviewsBySlug(slug: string): Promise<ProductReviewsResponse> {
    const product = await this.db.findProductBySlug(slug);
    if (!product || product.status !== 'ACTIVE' || product.sellerStatus !== 'APPROVED') {
      throw new NotFoundError('Product not found');
    }

    const records = await this.db.listProductReviews(product.id, false);
    const reviews = records.map(toProductReview);
    return {
      reviews,
      summary: buildRatingSummary(reviews),
    };
  }

  async moderateReview(
    reviewId: string,
    status: ReviewStatus,
    actorUserId = 'system',
  ): Promise<ProductReview> {
    const existing = await this.db.findReviewById(reviewId);
    if (!existing) {
      throw new NotFoundError('Review not found');
    }
    const updated = await this.db.transaction(async (tx) => {
      const moderated = await tx.moderateReviewStatus(reviewId, status);
      await tx.createAuditLog({
        actorUserId,
        action: 'REVIEW_MODERATED',
        entityType: 'Review',
        entityId: reviewId,
        metadata: { previousStatus: existing.status, nextStatus: status },
      });
      return moderated;
    });
    return toProductReview(updated);
  }
}
