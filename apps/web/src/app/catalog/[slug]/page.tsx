'use client';

import { CreateReviewSchema } from '@marketsphere/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import {
  addCartItem,
  createProductReview,
  formatPriceCents,
  getCatalogProduct,
  getProductReviews,
  moderateReviewStatus,
} from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

export default function ProductDetailPage() {
  const params = useParams<{ slug: string }>();
  const slug = typeof params.slug === 'string' ? params.slug : '';
  const queryClient = useQueryClient();
  const { user, tokens } = useAuth();
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [quantity, setQuantity] = useState(1);
  const [cartNotice, setCartNotice] = useState<string | null>(null);
  const [cartError, setCartError] = useState<string | null>(null);

  const [rating, setRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [reviewError, setReviewError] = useState<string | null>(null);

  const productQuery = useQuery({
    queryKey: ['catalog', 'product', slug],
    queryFn: () => getCatalogProduct(slug),
    enabled: Boolean(slug),
  });

  const reviewsQuery = useQuery({
    queryKey: ['catalog', 'reviews', slug],
    queryFn: () => getProductReviews(slug),
    enabled: Boolean(slug),
  });

  const addToCartMutation = useMutation({
    mutationFn: (payload: { variantId: string; quantity: number }) =>
      addCartItem(tokens!.accessToken, payload),
    onSuccess: () => {
      setCartError(null);
      setCartNotice('Added to cart.');
      void queryClient.invalidateQueries({ queryKey: ['cart', user?.id] });
    },
    onError: (err) => {
      setCartNotice(null);
      setCartError(err instanceof Error ? err.message : 'Unable to add to cart');
    },
  });

  const reviewMutation = useMutation({
    mutationFn: (payload: { productId: string; rating: number; title: string; comment: string }) =>
      createProductReview(tokens!.accessToken, payload.productId, {
        rating: payload.rating,
        title: payload.title,
        comment: payload.comment,
      }),
    onSuccess: () => {
      setReviewTitle('');
      setReviewComment('');
      setReviewError(null);
      void queryClient.invalidateQueries({ queryKey: ['catalog', 'reviews', slug] });
    },
    onError: (err) => {
      setReviewError(err instanceof Error ? err.message : 'Unable to submit review');
    },
  });

  const moderateMutation = useMutation({
    mutationFn: (reviewId: string) => moderateReviewStatus(tokens!.accessToken, reviewId, 'HIDDEN'),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['catalog', 'reviews', slug] });
    },
  });

  if (productQuery.isLoading) {
    return (
      <main className="mx-auto max-w-4xl px-6 py-16 text-sm text-slate-400">
        Loading product...
      </main>
    );
  }

  if (productQuery.isError || !productQuery.data) {
    return (
      <main className="mx-auto max-w-4xl px-6 py-16">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center">
          <h1 className="text-xl font-bold text-white">Product Not Available</h1>
          <p className="mt-2 text-sm text-slate-400">
            This item may be unpublished or removed by the seller.
          </p>
          <Link
            href="/catalog"
            className="mt-4 inline-block rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950"
          >
            Back to Catalog
          </Link>
        </div>
      </main>
    );
  }

  const product = productQuery.data.product;
  const activeVariant =
    product.variants.find((v) => v.id === selectedVariantId) ?? product.variants[0];
  const reviewSummary = reviewsQuery.data?.summary;

  function handleReviewSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setReviewError(null);

    const parsed = CreateReviewSchema.safeParse({
      rating,
      title: reviewTitle,
      comment: reviewComment,
    });

    if (!parsed.success) {
      setReviewError(parsed.error.issues[0]?.message ?? 'Invalid review input');
      return;
    }

    reviewMutation.mutate({ productId: product.id, ...parsed.data });
  }

  return (
    <main className="mx-auto max-w-4xl space-y-8 px-6 py-12">
      <Link href="/catalog" className="text-xs text-slate-400 hover:text-white">
        ← Back to Catalog
      </Link>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span>{product.categoryName}</span>
          <span>Sold by {product.sellerStoreName}</span>
        </div>

        <h1 className="mt-2 text-3xl font-bold text-white">{product.title}</h1>
        {product.description && (
          <p className="mt-3 text-sm text-slate-300">{product.description}</p>
        )}

        {activeVariant && (
          <div className="mt-6 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-bold text-emerald-400">
                {formatPriceCents(activeVariant.priceCents)}
              </span>
              <span className="text-xs text-slate-400">
                SKU: {activeVariant.sku} · {activeVariant.availableStock} available
              </span>
            </div>
          </div>
        )}

        <div className="mt-6">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Select Variant
          </h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {product.variants.map((variant) => {
              const isSelected = activeVariant?.id === variant.id;
              return (
                <button
                  key={variant.id}
                  type="button"
                  onClick={() => setSelectedVariantId(variant.id)}
                  className={`rounded-lg px-3 py-2 text-xs font-medium ${
                    isSelected
                      ? 'bg-emerald-500 text-slate-950'
                      : 'border border-slate-700 text-slate-200 hover:bg-slate-800'
                  }`}
                >
                  {variant.title} ({formatPriceCents(variant.priceCents)})
                </button>
              );
            })}
          </div>
        </div>

        {activeVariant && (
          <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-slate-800 pt-6">
            <input
              type="number"
              min={1}
              max={Math.max(1, activeVariant.availableStock)}
              value={quantity}
              onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
              className="w-20 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
            {tokens ? (
              <button
                type="button"
                disabled={activeVariant.availableStock === 0 || addToCartMutation.isPending}
                onClick={() => addToCartMutation.mutate({ variantId: activeVariant.id, quantity })}
                className="rounded-lg bg-emerald-500 px-5 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-40"
              >
                {activeVariant.availableStock === 0
                  ? 'Out of Stock'
                  : addToCartMutation.isPending
                    ? 'Adding...'
                    : 'Add to Cart'}
              </button>
            ) : (
              <Link
                href="/login"
                className="rounded-lg bg-emerald-500 px-5 py-2 text-sm font-semibold text-slate-950"
              >
                Sign in to Buy
              </Link>
            )}

            {cartNotice && (
              <span className="text-xs text-emerald-400">
                {cartNotice}{' '}
                <Link href="/cart" className="underline">
                  View Cart
                </Link>
              </span>
            )}
            {cartError && <span className="text-xs text-rose-400">{cartError}</span>}
          </div>
        )}
      </div>

      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold text-white">Verified Customer Reviews</h2>
            <p className="text-xs text-slate-400">
              {reviewSummary
                ? `Average ${reviewSummary.averageRating} / 5 (${reviewSummary.totalReviews} reviews)`
                : 'Loading ratings...'}
            </p>
          </div>
        </div>

        <div className="mt-6 space-y-3">
          {reviewsQuery.data?.reviews.map((review) => (
            <div
              key={review.id}
              className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-white">{review.title}</span>
                  <span className="text-amber-400">{'★'.repeat(review.rating)}</span>
                  {review.verifiedPurchase && (
                    <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-300">
                      Verified Purchase
                    </span>
                  )}
                </div>
                {user?.role === 'ADMIN' && (
                  <button
                    type="button"
                    onClick={() => moderateMutation.mutate(review.id)}
                    className="text-rose-400 hover:underline"
                  >
                    Hide Review
                  </button>
                )}
              </div>
              <p className="mt-2 text-slate-300">{review.comment}</p>
              <p className="mt-2 text-slate-500">By {review.buyerName}</p>
            </div>
          ))}

          {reviewsQuery.data?.reviews.length === 0 && (
            <p className="text-xs text-slate-400">No reviews published yet.</p>
          )}
        </div>

        {tokens && (
          <form
            onSubmit={handleReviewSubmit}
            className="mt-8 space-y-3 border-t border-slate-800 pt-6"
          >
            <h3 className="text-sm font-semibold text-white">Write a Verified Review</h3>
            <div className="grid gap-3 sm:grid-cols-3">
              <select
                value={rating}
                onChange={(e) => setRating(Number(e.target.value))}
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              >
                <option value={5}>5 Stars</option>
                <option value={4}>4 Stars</option>
                <option value={3}>3 Stars</option>
                <option value={2}>2 Stars</option>
                <option value={1}>1 Star</option>
              </select>
              <input
                type="text"
                required
                value={reviewTitle}
                onChange={(e) => setReviewTitle(e.target.value)}
                placeholder="Summary headline"
                className="sm:col-span-2 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <textarea
              rows={3}
              required
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="Share your experience with this product..."
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
            {reviewError && <p className="text-xs text-rose-400">{reviewError}</p>}
            <button
              type="submit"
              disabled={reviewMutation.isPending}
              className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
            >
              {reviewMutation.isPending ? 'Submitting...' : 'Submit Review'}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
