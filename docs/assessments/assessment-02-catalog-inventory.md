# Assessment 02: Multi-Vendor Catalog, Variants & Inventory Management

## Overview

Assessment 02 implements category taxonomy, multi-vendor product/variant creation, public storefront catalog browsing, seller ownership guards, and concurrency-safe inventory operations.

## Database Schema (`packages/db/prisma/schema.prisma`)

- `ProductStatus` (`DRAFT`, `ACTIVE`, `ARCHIVED`)
- `Category`: Unique `slug`, display `name`, and optional `description`.
- `Product`: Belongs to `SellerProfile` (`sellerId`) and `Category` (`categoryId`), with unique `slug` and `status`.
- `ProductVariant`: Belongs to `Product` (`productId`), unique uppercase `sku`, integer `priceCents`, `stock`, `reservedStock`, and optimistic `version` counter.

## Concurrency & Security Invariants

1. **Approved Seller Gate**: Only `SELLER` users whose `SellerProfile.status === 'APPROVED'` can create products (`403 Forbidden` for `PENDING` or `SUSPENDED` sellers).
2. **Public Catalog Visibility**: `GET /api/v1/catalog` and `GET /api/v1/catalog/:slug` strictly return `ACTIVE` products belonging to `APPROVED` sellers.
3. **Seller Ownership Enforcement**: `updateProduct` and `adjustVariantStock` call `assertSellerOwnership(actor, product.sellerUserId)` to block cross-seller mutations while permitting `ADMIN` overrides.
4. **Concurrency-Safe Inventory Operations**:
   - `adjustVariantStockAtomic` updates `stock` in a single conditional statement requiring `(stock + delta) >= reservedStock` and `(stock + delta) >= 0`.
   - `reserveVariantStockAtomic` increments `reservedStock` atomically only when `(stock - reservedStock) >= quantity`, preventing overselling under concurrent requests.

## API Endpoints (`apps/api`)

| Method  | Path                                                           | Auth / Role           | Purpose                                      |
| ------- | -------------------------------------------------------------- | --------------------- | -------------------------------------------- |
| `GET`   | `/api/v1/categories`                                           | Public                | List all categories                          |
| `POST`  | `/api/v1/admin/categories`                                     | `ADMIN`               | Create a new category                        |
| `GET`   | `/api/v1/catalog`                                              | Public                | Paginated search/filter of `ACTIVE` products |
| `GET`   | `/api/v1/catalog/:slug`                                        | Public                | Product detail & variant list                |
| `GET`   | `/api/v1/seller/products`                                      | `SELLER`              | List seller's own products                   |
| `POST`  | `/api/v1/seller/products`                                      | `SELLER` (`APPROVED`) | Create product + variants transactionally    |
| `PATCH` | `/api/v1/seller/products/:productId`                           | `SELLER` / `ADMIN`    | Update owned product details/status          |
| `PATCH` | `/api/v1/seller/products/:productId/variants/:variantId/stock` | `SELLER` / `ADMIN`    | Atomically adjust variant stock              |

## Frontend Pages (`apps/web`)

- `/catalog`: Storefront product grid with search and category filtering.
- `/catalog/[slug]`: Product detail view with variant/SKU selector and available stock.
- `/seller/products`: Seller product publisher and stock adjustment console.
