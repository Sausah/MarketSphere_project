# MarketSphere Architecture Overview

## 1. System Topology (Phase 0 Foundation)

MarketSphere separates user-facing storefront/portal rendering, transactional marketplace business logic, and AI/semantic workloads into dedicated services within a single monorepo:

```mermaid
flowchart LR
  User["Buyer / Seller / Admin"] --> Web["apps/web (Next.js App Router :3000)"]
  Web --> Api["apps/api (Express.js REST + OpenAPI :4000)"]
  Web --> Ai["apps/ai (FastAPI + LangGraph :8000)"]
  Api --> Db["PostgreSQL 16 + pgvector (:5432)"]
  Api --> Redis["Redis 7 + BullMQ (:6379)"]
  Ai --> Db
  Ai --> Redis
```

## 2. Service Responsibilities

| Component            | Path              | Responsibility                                                                                             | Current Status                                                                                                                          |
| -------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| **Web Frontend**     | `apps/web`        | Storefront, seller portal, admin console using Next.js App Router, Tailwind CSS, and TanStack Query.       | Health, auth, `/catalog*`, `/assistant`, `/cart`, `/orders`, `/disputes`, `/seller/*`, `/admin/sellers`, Playwright E2E, `Dockerfile`.  |
| **Core API**         | `apps/api`        | Auth, RBAC, seller ownership enforcement, transactional checkout, inventory locking, and BullMQ jobs.      | All marketplace routes (incl. `/disputes`), rate limiting, Redis cache-aside, Helmet hardening, BullMQ, `Dockerfile`.                   |
| **AI Service**       | `apps/ai`         | Semantic search (`pgvector`), LangGraph workflows, deterministic mock providers, and human-approval gates. | `/health`, `/ready`, `/docs`, `/ai/embeddings`, `/ai/search/semantic`, `/ai/assistant/*`, `Dockerfile`.                                 |
| **Shared Package**   | `packages/shared` | Shared Zod schemas, RBAC role constants, and typed HTTP error classes.                                     | Auth, seller, catalog, search, assistant, analytics, audit, dispute, order/cart, payment/payout, review, health, role, error contracts. |
| **Database Package** | `packages/db`     | Prisma schema (`pgvector` extension enabled) and singleton `PrismaClient` + health probe.                  | Configured with auth, seller, catalog, `ProductEmbedding`, `AiActionProposal`, `AuditLog`, `Dispute`, cart, order, payment, review.     |

## 3. Core Architectural Invariants

The platform enforces these cross-cutting rules across all upcoming assessments:

1. **Backend Authorization & Ownership**: RBAC (`BUYER`, `SELLER`, `ADMIN`) and seller resource ownership are enforced on the API server (`apps/api`), never solely in frontend UI.
2. **Transactional Integrity & Concurrency Safety**: Order placement, multi-vendor splits, and inventory reservation will execute inside PostgreSQL transactions (`prisma.$transaction`) using concurrency-safe updates/row locks to prevent overselling.
3. **Idempotency**: Checkout requests and webhook handlers will require idempotency keys persisted in PostgreSQL/Redis.
4. **Structured Observability**: Both `apps/api` (Pino) and `apps/ai` (JSON logger) emit structured JSON logs with request correlation IDs (`x-request-id`) and separate liveness (`/health`) from dependency-aware readiness (`/ready`).
5. **AI Safety & Graceful Degradation**: `apps/ai` defaults to `AI_PROVIDER=mock` for deterministic testing and enforces `AI_REQUIRE_HUMAN_APPROVAL=true` before consequential AI actions. Upstream AI failures must degrade gracefully without breaking core commerce paths.
