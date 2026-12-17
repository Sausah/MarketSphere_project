# ADR 0001: Monorepo Layout and Service Boundaries

- **Status:** Accepted
- **Date:** 2026-12-14

## Context

MarketSphere requires a full-stack TypeScript frontend and transactional API alongside a Python FastAPI + LangGraph AI service, unified database migrations, and shared validation schemas.

## Decision

1. Use **npm workspaces** at the repository root managing `apps/web`, `apps/api`, `packages/shared`, and `packages/db`, while keeping `apps/ai` as a self-contained Python project (`pyproject.toml` + `requirements*.txt`) in the same repository.
2. Centralize Prisma schema and generated client inside `packages/db` so API handlers, workers, and test suites share a single typed database layer.
3. Centralize cross-cutting error types, RBAC role definitions, and health/API contract Zod schemas inside `packages/shared`.
4. Use `pgvector/pgvector:pg16` in `docker-compose.yml` from Phase 0 so vector similarity capabilities are natively available without later container replacement.

## Consequences

- Single PRs can update database schemas, backend endpoints, frontend clients, and AI contracts atomically.
- Node.js workspaces require `packages/shared` and `packages/db` to compile/generate cleanly before downstream apps build.
- Python tooling (`ruff`, `pytest`) stays isolated from Node.js linting (`eslint`, `prettier`).
