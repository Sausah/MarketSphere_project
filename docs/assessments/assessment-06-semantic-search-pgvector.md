# Assessment 06: Semantic Product Search & AI Embeddings (`pgvector` + FastAPI)

## Overview

Assessment 06 introduces semantic product embeddings with PostgreSQL `pgvector`, deterministic mock embedding/ranking endpoints in the Python FastAPI service (`apps/ai`), graceful lexical fallback in the Express API (`apps/api`), and an interactive AI search toggle in the Next.js catalog UI (`apps/web`).

## Database Schema (`packages/db/prisma/schema.prisma`)

- `ProductEmbedding`: One-to-one with `Product`, storing `model`, `dimension`, and `embedding Unsupported("vector(1536)")?` powered by PostgreSQL's `vector` (`pgvector`) extension.

## AI Service (`apps/ai`)

- `DeterministicMockEmbeddingProvider` (`apps/ai/app/services/embeddings.py`): Produces deterministic unit-L2 vectors of dimension `1536` from tokenized text + e-commerce synonym expansion, ensuring reproducible tests with zero external API keys.
- `POST /ai/embeddings`: Generates deterministic text embeddings.
- `POST /ai/search/semantic`: Ranks candidate products by cosine similarity (`0.0` to `1.0`).

## Graceful Degradation (`apps/api`)

- `HttpAiSearchClient` (`apps/api/src/lib/aiClient.ts`) calls `AI_SERVICE_URL/ai/search/semantic` with an `AbortSignal.timeout(AI_TIMEOUT_MS)` guard.
- If the AI service times out, errors, or is unreachable, `SearchService` (`apps/api/src/services/search.service.ts`) automatically falls back to deterministic lexical token scoring and returns `{ mode: "lexical_fallback", degraded: true, results }` with HTTP `200` rather than failing the user search.
