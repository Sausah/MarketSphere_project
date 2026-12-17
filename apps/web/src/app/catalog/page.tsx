'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { formatPriceCents, listCatalog, listCategories, semanticSearchCatalog } from '@/lib/api';

export default function CatalogPage() {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [semanticMode, setSemanticMode] = useState(false);

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: listCategories,
  });

  const trimmedSearch = search.trim();
  const useSemantic = semanticMode && trimmedSearch.length > 0;

  const catalogQuery = useQuery({
    queryKey: ['catalog', trimmedSearch, selectedCategory],
    queryFn: () =>
      listCatalog({
        ...(trimmedSearch ? { search: trimmedSearch } : {}),
        ...(selectedCategory ? { categorySlug: selectedCategory } : {}),
      }),
    enabled: !useSemantic,
  });

  const semanticQuery = useQuery({
    queryKey: ['catalog', 'semantic', trimmedSearch],
    queryFn: () => semanticSearchCatalog(trimmedSearch, 12),
    enabled: useSemantic,
  });

  const displayItems = useSemantic
    ? (semanticQuery.data?.results.map((r) => ({
        product: r.product,
        score: r.score,
        matchType: r.matchType,
      })) ?? [])
    : (catalogQuery.data?.items.map((product) => ({
        product,
        score: null as number | null,
        matchType: null as string | null,
      })) ?? []);

  const isLoading = useSemantic ? semanticQuery.isLoading : catalogQuery.isLoading;
  const activeError = useSemantic ? semanticQuery.error : catalogQuery.error;

  return (
    <main className="mx-auto max-w-5xl px-6 py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-white">Marketplace Catalog</h1>
          <p className="mt-1 text-sm text-slate-400">
            Browse active products from verified MarketSphere sellers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search products or intent..."
            className="w-64 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setSemanticMode((prev) => !prev)}
            className={`rounded-lg px-3 py-2 text-xs font-semibold ${
              semanticMode
                ? 'bg-emerald-500 text-slate-950'
                : 'border border-slate-700 text-slate-300 hover:bg-slate-800'
            }`}
          >
            {semanticMode ? 'AI Semantic: ON' : 'AI Semantic: OFF'}
          </button>
        </div>
      </div>

      {useSemantic && semanticQuery.data && (
        <div className="mt-4 rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-2 text-xs text-slate-300">
          Search mode: <strong className="text-emerald-300">{semanticQuery.data.mode}</strong>
          {semanticQuery.data.degraded &&
            ' (AI service unavailable — degraded gracefully to lexical fallback)'}
        </div>
      )}

      {!useSemantic && (
        <div className="mt-6 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedCategory('')}
            className={`rounded-full px-3 py-1 text-xs font-medium ${
              selectedCategory === ''
                ? 'bg-emerald-500 text-slate-950'
                : 'border border-slate-700 text-slate-300 hover:bg-slate-800'
            }`}
          >
            All Categories
          </button>
          {categoriesQuery.data?.categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.slug)}
              className={`rounded-full px-3 py-1 text-xs font-medium ${
                selectedCategory === cat.slug
                  ? 'bg-emerald-500 text-slate-950'
                  : 'border border-slate-700 text-slate-300 hover:bg-slate-800'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      )}

      {isLoading && <p className="mt-10 text-sm text-slate-400">Loading marketplace catalog...</p>}

      {activeError && (
        <p className="mt-10 text-sm text-rose-400">
          {activeError instanceof Error ? activeError.message : 'Unable to load catalog'}
        </p>
      )}

      <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {displayItems.map(({ product, score }) => {
          const minPrice = Math.min(...product.variants.map((v) => v.priceCents));
          const totalAvailable = product.variants.reduce((sum, v) => sum + v.availableStock, 0);

          return (
            <Link
              key={product.id}
              href={`/catalog/${product.slug}`}
              className="group rounded-2xl border border-slate-800 bg-slate-900/70 p-5 transition hover:border-emerald-500/50"
            >
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>{product.categoryName}</span>
                <span>{product.sellerStoreName}</span>
              </div>
              <h2 className="mt-2 text-lg font-semibold text-white group-hover:text-emerald-300">
                {product.title}
              </h2>
              {product.description && (
                <p className="mt-1 line-clamp-2 text-xs text-slate-400">{product.description}</p>
              )}
              <div className="mt-4 flex items-center justify-between text-sm">
                <span className="font-bold text-emerald-400">{formatPriceCents(minPrice)}</span>
                <span className="text-xs text-slate-400">
                  {score !== null
                    ? `Match ${(score * 100).toFixed(0)}%`
                    : totalAvailable > 0
                      ? `${totalAvailable} in stock`
                      : 'Out of stock'}
                </span>
              </div>
            </Link>
          );
        })}
      </div>

      {!isLoading && displayItems.length === 0 && (
        <div className="mt-10 rounded-2xl border border-slate-800 bg-slate-900/50 p-8 text-center text-sm text-slate-400">
          No matching active products found.
        </div>
      )}
    </main>
  );
}
