# Assessment 01: Authentication, RBAC & Seller Onboarding

## Overview

Assessment 01 delivers the identity, authentication, role-based access control (RBAC), and multi-vendor seller onboarding foundation for MarketSphere.

## Database Schema (`packages/db/prisma/schema.prisma`)

- `UserRole` (`BUYER`, `SELLER`, `ADMIN`)
- `SellerStatus` (`PENDING`, `APPROVED`, `SUSPENDED`)
- `User`: Stores normalized lowercase emails, `bcryptjs` password hashes, active flag, and role.
- `RefreshToken`: Stores SHA-256 hashes of issued refresh tokens (`tokenHash`), expiry timestamps, revocation timestamps (`revokedAt`), and rotation chains (`replacedByTokenId`).
- `SellerProfile`: One-to-one with `User` (`userId` unique), unique storefront `slug`, and moderation `status`.

## Security & Transactional Invariants

1. **Public Signup Restriction**: `RegisterSchema` in `packages/shared` restricts public registration to `BUYER` or `SELLER` (blocks `ADMIN` self-registration).
2. **Hashed Refresh Tokens & Reuse Detection**: Raw refresh tokens are never persisted in PostgreSQL; only SHA-256 digests are stored. Replaying a previously rotated refresh token triggers automatic revocation of all active sessions for that user inside `db.transaction(...)`.
3. **Backend RBAC & Ownership Enforcement**:
   - `authenticate` verifies the Bearer access JWT and attaches `req.user`.
   - `requireRole(...roles)` enforces role restrictions on Express routes.
   - `assertSellerOwnership(actor, ownerUserId)` ensures sellers can modify only their own storefront while allowing `ADMIN` governance overrides.
4. **Transactional Seller Onboarding**: `SellerService.onboardSeller` executes inside `db.transaction(...)` to verify uniqueness of `userId` and `slug`, create `SellerProfile` in `PENDING` status, and promote `BUYER` accounts to `SELLER`.

## API Endpoints (`apps/api`)

| Method  | Path                                     | Auth / Role       | Purpose                                           |
| ------- | ---------------------------------------- | ----------------- | ------------------------------------------------- |
| `POST`  | `/api/v1/auth/register`                  | Public            | Register `BUYER` or `SELLER` and issue token pair |
| `POST`  | `/api/v1/auth/login`                     | Public            | Authenticate user and issue token pair            |
| `POST`  | `/api/v1/auth/refresh`                   | Public            | Rotate refresh token with reuse detection         |
| `POST`  | `/api/v1/auth/logout`                    | Public            | Revoke refresh token                              |
| `GET`   | `/api/v1/auth/me`                        | Authenticated     | Return current user profile                       |
| `POST`  | `/api/v1/sellers/onboard`                | `BUYER`, `SELLER` | Create seller storefront (`PENDING`)              |
| `GET`   | `/api/v1/sellers/me`                     | `SELLER`, `ADMIN` | Fetch current user's seller profile               |
| `PATCH` | `/api/v1/sellers/me`                     | `SELLER`          | Update owned seller profile                       |
| `GET`   | `/api/v1/admin/sellers`                  | `ADMIN`           | List seller profiles (optional `?status=` filter) |
| `PATCH` | `/api/v1/admin/sellers/:sellerId/status` | `ADMIN`           | Approve or suspend a seller                       |

## Frontend Pages (`apps/web`)

- `/register`: Buyer/Seller registration form with Zod validation.
- `/login`: Sign-in page storing session via `AuthProvider`.
- `/seller/onboarding`: Seller onboarding and storefront profile editor.
- `/admin/sellers`: Admin seller governance console.

## Automated Tests

- `packages/shared/src/index.test.ts`: Validates `RegisterSchema`, `OnboardSellerSchema`, and `UpdateSellerStatusSchema`.
- `apps/api/tests/auth.test.ts`: Tests registration, duplicate email `409`, `ADMIN` signup rejection `400`, login/me `401`/`200`, refresh token rotation, reuse detection session revocation, and logout revocation using `InMemoryMarketplaceDb`.
- `apps/api/tests/sellers.test.ts`: Tests transactional buyer-to-seller promotion, slug conflicts, RBAC `403` guards across `BUYER`/`SELLER`/`ADMIN`, admin approval transitions, and `assertSellerOwnership`.
- `apps/web/src/lib/api.test.ts`: Tests `apiFetch` Bearer attachment and `ApiClientError` handling.
