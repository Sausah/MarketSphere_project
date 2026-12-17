# Assessment 04: Sandbox Payments, HMAC Webhooks & Seller Payouts

## Overview

Assessment 04 integrates sandbox payment intents, HMAC-SHA256 signed webhook verification, idempotent settlement, inventory commit/release lifecycle, and vendor payout ledger generation.

## Database Schema (`packages/db/prisma/schema.prisma`)

- `PaymentStatus` (`REQUIRES_PAYMENT`, `PROCESSING`, `SUCCEEDED`, `FAILED`, `REFUNDED`)
- `PayoutStatus` (`PENDING`, `PAID`)
- `PaymentIntent`: One-to-one with `Order` (`orderId` unique), storing `amountCents`, `provider`, `providerRef`, and `status`.
- `WebhookEvent`: Unique over `(provider, eventId)` to guarantee idempotent webhook processing.
- `SellerPayout`: One-to-one with `VendorOrder` (`vendorOrderId` unique), recording `grossCents`, 10% `platformFeeCents`, 90% `netCents`, and settlement status.

## Security & Transactional Invariants

1. **HMAC-SHA256 Webhook Verification**: `POST /api/v1/webhooks/payments` captures the exact raw request buffer (`req.rawBody`) and verifies `X-MarketSphere-Signature: sha256=...` using `crypto.timingSafeEqual`. Invalid signatures return `401`.
2. **Idempotent Webhook Processing**: Inside `db.transaction(...)`, duplicate `(provider, eventId)` deliveries return `200` with `X-Idempotent-Replay: true` without committing stock twice or duplicating payout entries.
3. **Stock Commit & Release**:
   - `payment.succeeded` calls `commitVariantStockAtomic(variantId, quantity)` (decrementing both `stock` and `reservedStock`) and generates per-vendor `SellerPayout` ledger rows.
   - `payment.failed` releases `reservedStock` via `releaseVariantStockAtomic` and cancels the order and vendor sub-orders.
4. **Role & Ownership Enforcement**: Buyers can create/view intents only for their own orders; sellers can inspect only their own payouts; only `ADMIN` can settle payouts (`PAID`).

## API Endpoints (`apps/api`)

| Method  | Path                                                 | Auth / Role              | Purpose                                             |
| ------- | ---------------------------------------------------- | ------------------------ | --------------------------------------------------- |
| `POST`  | `/api/v1/payments/intents`                           | Buyer owner / `ADMIN`    | Create or retrieve payment intent for order         |
| `GET`   | `/api/v1/payments/orders/:orderId`                   | Buyer owner / `ADMIN`    | Retrieve payment intent status                      |
| `POST`  | `/api/v1/webhooks/payments`                          | HMAC-SHA256 signed       | Idempotent settlement webhook handler               |
| `POST`  | `/api/v1/sandbox/payments/:paymentIntentId/simulate` | Authenticated (non-prod) | Trigger signed sandbox settlement for local testing |
| `GET`   | `/api/v1/seller/payouts`                             | `SELLER`                 | View seller's payout ledger                         |
| `GET`   | `/api/v1/admin/payouts`                              | `ADMIN`                  | List all marketplace payouts                        |
| `PATCH` | `/api/v1/admin/payouts/:payoutId/settle`             | `ADMIN`                  | Mark a payout `PAID`                                |
