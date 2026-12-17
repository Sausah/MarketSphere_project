'use client';

import { CreateProductSchema } from '@marketsphere/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import {
  adjustVariantStock,
  createSellerProduct,
  formatPriceCents,
  listCategories,
  listSellerProducts,
} from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export default function SellerProductsPage() {
  const queryClient = useQueryClient();
  const { user, tokens, hydrated } = useAuth();
  const accessToken = tokens?.accessToken;

  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [description, setDescription] = useState('');
  const [sku, setSku] = useState('');
  const [variantTitle, setVariantTitle] = useState('Standard');
  const [priceDollars, setPriceDollars] = useState('29.99');
  const [stock, setStock] = useState('10');
  const [formError, setFormError] = useState<string | null>(null);

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: listCategories,
  });

  const productsQuery = useQuery({
    queryKey: ['seller', 'products', user?.id],
    queryFn: () => listSellerProducts(accessToken!),
    enabled: Boolean(accessToken && user?.role === 'SELLER'),
  });

  const createMutation = useMutation({
    mutationFn: (payload: Parameters<typeof createSellerProduct>[1]) =>
      createSellerProduct(accessToken!, payload),
    onSuccess: () => {
      setTitle('');
      setSlug('');
      setDescription('');
      setSku('');
      void queryClient.invalidateQueries({ queryKey: ['seller', 'products', user?.id] });
    },
    onError: (err) => {
      setFormError(err instanceof Error ? err.message : 'Unable to create product');
    },
  });

  const stockMutation = useMutation({
    mutationFn: ({
      productId,
      variantId,
      delta,
    }: {
      productId: string;
      variantId: string;
      delta: number;
    }) => adjustVariantStock(accessToken!, productId, variantId, delta),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['seller', 'products', user?.id] });
    },
  });

  if (!hydrated) {
    return <main className="mx-auto max-w-4xl px-6 py-16 text-sm text-slate-400">Loading...</main>;
  }

  if (!user || !accessToken || user.role !== 'SELLER') {
    return (
      <main className="mx-auto max-w-xl px-6 py-16">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center">
          <h1 className="text-xl font-bold text-white">Seller Products</h1>
          <p className="mt-2 text-sm text-slate-400">
            Sign in with an approved SELLER account to manage catalog items and inventory.
          </p>
          <Link
            href="/seller/onboarding"
            className="mt-5 inline-block rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950"
          >
            Go to Seller Portal
          </Link>
        </div>
      </main>
    );
  }

  function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const effectiveCategoryId = categoryId || categoriesQuery.data?.categories[0]?.id || '';
    const parsedPriceCents = Math.round(Number(priceDollars) * 100);
    const parsed = CreateProductSchema.safeParse({
      title,
      slug: slug || slugify(title),
      categoryId: effectiveCategoryId,
      description: description || undefined,
      status: 'ACTIVE',
      variants: [
        {
          sku,
          title: variantTitle,
          priceCents: parsedPriceCents,
          stock: Number(stock),
        },
      ],
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Invalid product input');
      return;
    }

    createMutation.mutate(parsed.data);
  }

  return (
    <main className="mx-auto max-w-5xl px-6 py-12">
      <h1 className="text-3xl font-bold text-white">Seller Catalog & Inventory</h1>
      <p className="mt-1 text-sm text-slate-400">
        Publish products and perform concurrency-safe inventory adjustments.
      </p>

      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <form
          onSubmit={handleCreate}
          className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-6"
        >
          <h2 className="text-lg font-semibold text-white">Add New Product</h2>

          <div>
            <label htmlFor="title" className="block text-xs font-medium text-slate-300">
              Product Title
            </label>
            <input
              id="title"
              type="text"
              required
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setSlug(slugify(e.target.value));
              }}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="slug" className="block text-xs font-medium text-slate-300">
                Slug
              </label>
              <input
                id="slug"
                type="text"
                required
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label htmlFor="category" className="block text-xs font-medium text-slate-300">
                Category
              </label>
              <select
                id="category"
                value={categoryId || categoriesQuery.data?.categories[0]?.id || ''}
                onChange={(e) => setCategoryId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              >
                {categoriesQuery.data?.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="sku" className="block text-xs font-medium text-slate-300">
                SKU
              </label>
              <input
                id="sku"
                type="text"
                required
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="AUDIO-001"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label htmlFor="variantTitle" className="block text-xs font-medium text-slate-300">
                Variant Label
              </label>
              <input
                id="variantTitle"
                type="text"
                required
                value={variantTitle}
                onChange={(e) => setVariantTitle(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="price" className="block text-xs font-medium text-slate-300">
                Price (USD)
              </label>
              <input
                id="price"
                type="number"
                step="0.01"
                min="0.01"
                required
                value={priceDollars}
                onChange={(e) => setPriceDollars(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label htmlFor="stock" className="block text-xs font-medium text-slate-300">
                Initial Stock
              </label>
              <input
                id="stock"
                type="number"
                min="0"
                required
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
          </div>

          {formError && <p className="text-xs text-rose-400">{formError}</p>}

          <button
            type="submit"
            disabled={createMutation.isPending}
            className="w-full rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
          >
            {createMutation.isPending ? 'Publishing...' : 'Create Product'}
          </button>
        </form>

        <div className="space-y-4">
          <h2 className="text-lg font-semibold text-white">Your Inventory</h2>
          {productsQuery.data?.products.map((product) => (
            <div
              key={product.id}
              className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-white">{product.title}</h3>
                <span className="text-xs text-sky-300">{product.status}</span>
              </div>
              <div className="mt-3 space-y-2">
                {product.variants.map((variant) => (
                  <div
                    key={variant.id}
                    className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-medium text-slate-200">{variant.sku}</span> ·{' '}
                      <span className="text-emerald-400">
                        {formatPriceCents(variant.priceCents)}
                      </span>
                      <span className="ml-2 text-slate-400">
                        Stock: {variant.stock} (Avail: {variant.availableStock})
                      </span>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          stockMutation.mutate({
                            productId: product.id,
                            variantId: variant.id,
                            delta: -1,
                          })
                        }
                        className="rounded border border-slate-700 px-2 py-0.5 text-slate-200 hover:bg-slate-800"
                      >
                        -1
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          stockMutation.mutate({
                            productId: product.id,
                            variantId: variant.id,
                            delta: 5,
                          })
                        }
                        className="rounded border border-slate-700 px-2 py-0.5 text-emerald-300 hover:bg-slate-800"
                      >
                        +5
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
