# Assessment 08: Seller & Admin Analytics, Audit Logs & Playwright E2E

## Overview

Assessment 08 delivers seller-scoped revenue/inventory analytics, platform-wide admin analytics, an immutable governance audit log (`AuditLog`), and a Playwright E2E testing setup for `apps/web`.

## Database & Audit Trail (`packages/db/prisma/schema.prisma`)

- `AuditLog`: Persists `actorUserId`, `action`, `entityType`, `entityId`, `metadata`, and `createdAt` inside the same database transaction as critical admin governance actions (`SELLER_APPROVED`, `SELLER_SUSPENDED`, `PAYOUT_SETTLED`, `REVIEW_MODERATED`, `AI_PROPOSAL_DECIDED`).

## Endpoints (`apps/api`)

| Method | Path                       | Auth / Role | Purpose                                                               |
| ------ | -------------------------- | ----------- | --------------------------------------------------------------------- |
| `GET`  | `/api/v1/seller/analytics` | `SELLER`    | Seller-scoped revenue, payouts, ratings, and low-stock SKUs (`<= 5`)  |
| `GET`  | `/api/v1/admin/analytics`  | `ADMIN`     | Platform GMV, 10% fee revenue, seller breakdown, pending AI approvals |
| `GET`  | `/api/v1/admin/audit-logs` | `ADMIN`     | Governance audit log feed                                             |

## Web UI & Playwright (`apps/web`)

- `/seller/analytics`: Displays seller KPI cards and low-stock inventory warnings.
- `/admin/sellers`: Enhanced with platform KPIs and the live governance audit trail feed.
- [playwright.config.ts](file:///c:/Users/saurabh/OneDrive/Desktop/project_4/apps/web/playwright.config.ts) & [smoke.spec.ts](file:///c:/Users/saurabh/OneDrive/Desktop/project_4/apps/web/e2e/smoke.spec.ts): Playwright smoke spec (`npm run test:e2e --workspace=@marketsphere/web`).
