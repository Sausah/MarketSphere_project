import type { ProductDetail, SemanticSearchResponse } from '@marketsphere/shared';
import type { AiSearchClient } from '../lib/aiClient.js';
import type { DbProductRecord, MarketplaceDb } from '../lib/db.js';

function toProductDetail(record: DbProductRecord): ProductDetail {
  return {
    id: record.id,
    sellerId: record.sellerId,
    sellerStoreName: record.sellerStoreName,
    sellerSlug: record.sellerSlug,
    categoryId: record.categoryId,
    categoryName: record.categoryName,
    categorySlug: record.categorySlug,
    title: record.title,
    slug: record.slug,
    description: record.description,
    status: record.status,
    variants: record.variants.map((v) => ({
      id: v.id,
      productId: v.productId,
      sku: v.sku,
      title: v.title,
      priceCents: v.priceCents,
      stock: v.stock,
      reservedStock: v.reservedStock,
      availableStock: Math.max(0, v.stock - v.reservedStock),
      version: v.version,
      createdAt: v.createdAt.toISOString(),
      updatedAt: v.updatedAt.toISOString(),
    })),
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

function lexicalScore(query: string, product: DbProductRecord): number {
  const tokens = query
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  if (tokens.length === 0) return 0;

  const haystack =
    `${product.title} ${product.categoryName} ${product.description ?? ''}`.toLowerCase();
  const hits = tokens.filter((t) => haystack.includes(t)).length;
  return Number((hits / tokens.length).toFixed(4));
}

export class SearchService {
  constructor(
    private readonly db: MarketplaceDb,
    private readonly aiClient: AiSearchClient,
  ) {}

  async semanticSearch(query: string, limit: number): Promise<SemanticSearchResponse> {
    const { items } = await this.db.listPublicCatalog({ page: 1, limit: 50 });
    const byId = new Map(items.map((item) => [item.id, item]));

    const aiRanked = await this.aiClient.rankCandidates(
      query,
      items.map((item) => ({
        productId: item.id,
        title: item.title,
        description: item.description,
        categoryName: item.categoryName,
      })),
      limit,
    );

    if (aiRanked !== null) {
      const results = aiRanked
        .map((match) => {
          const product = byId.get(match.productId);
          if (!product) return null;
          return {
            product: toProductDetail(product),
            score: Math.max(0, Math.min(1, match.score)),
            matchType: 'semantic' as const,
          };
        })
        .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
        .filter((entry) => entry.score > 0)
        .slice(0, limit);

      return {
        query,
        mode: 'semantic',
        degraded: false,
        results,
      };
    }

    // Graceful degradation: deterministic lexical fallback when AI service is unavailable.
    const fallbackResults = items
      .map((item) => ({
        product: toProductDetail(item),
        score: lexicalScore(query, item),
        matchType: 'lexical_fallback' as const,
      }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);

    return {
      query,
      mode: 'lexical_fallback',
      degraded: true,
      results: fallbackResults,
    };
  }
}
