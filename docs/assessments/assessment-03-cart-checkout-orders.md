# Assessment 03: Shopping Cart, Multi-Vendor Checkout & Idempotent Orders

## Overview

Assessment 03 implements authenticated shopping carts, idempotent transactional checkout with multi-vendor order splitting, atomic inventory reservation, and seller-scoped fulfillment management.

## Database Schema (`packages/db/prisma/schema.prisma`)

- `OrderStatus` (`PENDING`, `CONFIRMED`, `PARTIALLY_FULFILLED`, `FULFILLED`, `CANCELLED`)
- `VendorOrderStatus` (`PENDING`, `CONFIRMED`, `PACKED`, `SHIPPED`, `DELIVERED`, `CANCELLED`)
- `Cart` & `CartItem`: Persistent per-user cart keyed by `[cartId, variantId]`.
- `Order`, `VendorOrder`, & `OrderItem`: Parent buyer order split into per-seller `VendorOrder` records with immutable price/SKU snapshots (`unitPriceCents`, `lineTotalCents`).
- `IdempotencyRecord`: Unique over `(userId, scope, key)` storing `requestHash`, `statusCode`, and `responseBody`.

## Transactional & Security Invariants

1. **Idempotent Checkout**: `POST /api/v1/orders/checkout` requires an `Idempotency-Key` header or body key. Replaying the same key and payload returns `200` with `X-Idempotent-Replay: true` without creating duplicate orders or double-reserving inventory. Reusing a key with a mismatched payload hash returns `409 Conflict`.
2. **Atomic Reservation & Rollback**: Inside `db.transaction(...)`, every cart item reserves stock using `reserveVariantStockAtomic`. If any later item fails availability checks, the entire transaction rolls back prior reservations.
3. **Multi-Vendor Splitting & Ownership**: Orders split by `sellerId`. Buyers can view only their own orders (`GET /api/v1/orders/:orderId`), and sellers can view/update only `VendorOrder` records belonging to their `SellerProfile` via `assertSellerOwnership`.

## API Endpoints (`apps/api`)

| Method   | Path                                          | Auth / Role              | Purpose                                    |
| -------- | --------------------------------------------- | ------------------------ | ------------------------------------------ |
| `GET`    | `/api/v1/cart`                                | Authenticated            | Fetch or initialize user cart              |
| `POST`   | `/api/v1/cart/items`                          | Authenticated            | Add SKU quantity to cart (validates stock) |
| `PATCH`  | `/api/v1/cart/items/:itemId`                  | Authenticated            | Update cart item quantity                  |
| `DELETE` | `/api/v1/cart/items/:itemId`                  | Authenticated            | Remove cart item                           |
| `POST`   | `/api/v1/orders/checkout`                     | Authenticated            | Idempotent multi-vendor checkout           |
| `GET`    | `/api/v1/orders`                              | Authenticated            | List buyer's orders                        |
| `GET`    | `/api/v1/orders/:orderId`                     | Buyer owner / `ADMIN`    | Fetch order detail with vendor splits      |
| `GET`    | `/api/v1/seller/orders`                       | `SELLER`                 | List incoming vendor sub-orders            |
| `PATCH`  | `/api/v1/seller/orders/:vendorOrderId/status` | `SELLER` owner / `ADMIN` | Update vendor sub-order fulfillment status |
