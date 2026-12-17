import { z } from 'zod';
import { ProductDetailSchema } from './catalog.js';

export const SEARCH_MODES = ['semantic', 'lexical_fallback'] as const;

export type SearchMode = (typeof SEARCH_MODES)[number];

export const SemanticSearchQuerySchema = z.object({
  q: z.string().trim().min(1, 'Search query is required').max(200),
  limit: z.coerce.number().int().min(1).max(30).default(10),
});

export type SemanticSearchQuery = z.infer<typeof SemanticSearchQuerySchema>;

export const SemanticSearchResultItemSchema = z.object({
  product: ProductDetailSchema,
  score: z.number().min(0).max(1),
  matchType: z.enum(SEARCH_MODES),
});

export type SemanticSearchResultItem = z.infer<typeof SemanticSearchResultItemSchema>;

export const SemanticSearchResponseSchema = z.object({
  query: z.string(),
  mode: z.enum(SEARCH_MODES),
  degraded: z.boolean(),
  results: z.array(SemanticSearchResultItemSchema),
});

export type SemanticSearchResponse = z.infer<typeof SemanticSearchResponseSchema>;
