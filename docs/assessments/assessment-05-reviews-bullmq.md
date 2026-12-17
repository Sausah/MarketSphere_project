# Assessment 05: Verified Reviews, Moderation & Async BullMQ Workers

## Overview

Assessment 05 adds verified-purchase product reviews, aggregated rating summaries, admin moderation controls, and a BullMQ + Redis asynchronous domain event queue with graceful degradation.

## Database Schema (`packages/db/prisma/schema.prisma`)

- `ReviewStatus` (`PUBLISHED`, `HIDDEN`)
- `Review`: References `Product` and `User` (`buyerId`), enforcing `@@unique([productId, buyerId])`, `verifiedPurchase`, `rating` (1–5), and moderation `status`.

## Key Invariants

1. **Verified Purchase Enforcement**: `ReviewService.createReview` verifies via `hasBuyerPurchasedProduct` that the user placed a non-cancelled order containing the product before permitting a review (`403 Forbidden` otherwise).
2. **One Review Per Buyer/Product**: Enforced both at the application layer (`409 Conflict`) and database unique index (`@@unique([productId, buyerId])`).
3. **Review Ownership & Moderation**: Only the author (or `ADMIN`) may edit or delete a review; only `ADMIN` may toggle `PUBLISHED` / `HIDDEN` visibility.
4. **BullMQ Asynchronous Jobs**: `order.confirmed`, `vendor_order.status_updated`, and `review.submitted` are dispatched via `MarketplaceJobQueue` (`BullMqJobQueue` in runtime, `InMemoryJobQueue` in tests). If Redis is unavailable, `BullMqJobQueue` logs a warning and degrades gracefully without failing synchronous commerce transactions.

## API Endpoints (`apps/api`)

| Method   | Path                                     | Auth / Role             | Purpose                                     |
| -------- | ---------------------------------------- | ----------------------- | ------------------------------------------- |
| `GET`    | `/api/v1/catalog/:slug/reviews`          | Public                  | List `PUBLISHED` reviews & rating breakdown |
| `POST`   | `/api/v1/products/:productId/reviews`    | Verified Purchaser      | Submit verified review                      |
| `PATCH`  | `/api/v1/reviews/:reviewId`              | Review Author / `ADMIN` | Edit review                                 |
| `DELETE` | `/api/v1/reviews/:reviewId`              | Review Author / `ADMIN` | Delete review                               |
| `PATCH`  | `/api/v1/admin/reviews/:reviewId/status` | `ADMIN`                 | Moderate review (`PUBLISHED` / `HIDDEN`)    |
