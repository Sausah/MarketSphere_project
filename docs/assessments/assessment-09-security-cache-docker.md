# Assessment 09: Rate Limiting, Caching, Security Hardening & Containerization

## Overview

Assessment 09 adds sliding-window rate limiting on authentication endpoints, Redis cache-aside catalog caching with write-through invalidation, hardened HTTP headers, multi-stage Dockerfiles for all three services, and full-stack Docker Compose orchestration.

## Security & Caching Implementation (`apps/api`)

1. **Rate Limiting ([rateLimit.ts](file:///c:/Users/saurabh/OneDrive/Desktop/project_4/apps/api/src/middleware/rateLimit.ts))**:
   - `RedisRateLimitStore` uses `INCR` + `PEXPIRE` on Redis and automatically degrades to `InMemoryRateLimitStore` if Redis is unavailable.
   - Applied to `/api/v1/auth/login` and `/api/v1/auth/register`, returning `429 Too Many Requests` with `Retry-After`, `X-RateLimit-Limit`, and `X-RateLimit-Remaining`.
2. **Cache-Aside Catalog Caching ([cache.ts](file:///c:/Users/saurabh/OneDrive/Desktop/project_4/apps/api/src/lib/cache.ts))**:
   - `CatalogService` caches `listCategories`, `listPublicCatalog`, and `getPublicProductBySlug`, and invalidates `catalog:*` entries on `createCategory`, `createProduct`, `updateProduct`, and `adjustVariantStock`.
3. **HTTP Hardening ([app.ts](file:///c:/Users/saurabh/OneDrive/Desktop/project_4/apps/api/src/app.ts))**:
   - Disables `x-powered-by`, enforces `helmet()` security headers, and caps JSON payloads at `1mb`.

## Containerization & CI

- Multi-stage Dockerfiles running as non-root users with `HEALTHCHECK` probes:
  - [apps/api/Dockerfile](file:///c:/Users/saurabh/OneDrive/Desktop/project_4/apps/api/Dockerfile)
  - [apps/web/Dockerfile](file:///c:/Users/saurabh/OneDrive/Desktop/project_4/apps/web/Dockerfile)
  - [apps/ai/Dockerfile](file:///c:/Users/saurabh/OneDrive/Desktop/project_4/apps/ai/Dockerfile)
- [docker-compose.yml](file:///c:/Users/saurabh/OneDrive/Desktop/project_4/docker-compose.yml): Default profile runs `postgres` (`pgvector`) + `redis`; `--profile app` builds and runs `ai`, `api`, and `web`.
- [ci.yml](file:///c:/Users/saurabh/OneDrive/Desktop/project_4/.github/workflows/ci.yml): Validates both Prisma schema (`db:validate`) and `docker compose config -q`.
