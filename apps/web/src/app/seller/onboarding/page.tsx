'use client';

import { OnboardSellerSchema } from '@marketsphere/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { ApiClientError, fetchMySeller, onboardSeller, updateMySeller } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export default function SellerOnboardingPage() {
  const queryClient = useQueryClient();
  const { user, tokens, updateUser, hydrated } = useAuth();
  const [storeName, setStoreName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const accessToken = tokens?.accessToken;

  const sellerQuery = useQuery({
    queryKey: ['seller', 'me', user?.id],
    queryFn: () => fetchMySeller(accessToken!),
    enabled: Boolean(accessToken && user && user.role !== 'BUYER'),
    retry: (failureCount, error) => {
      if (error instanceof ApiClientError && error.status === 404) return false;
      return failureCount < 1;
    },
  });

  const onboardMutation = useMutation({
    mutationFn: (payload: { storeName: string; slug: string; description?: string }) =>
      onboardSeller(accessToken!, payload),
    onSuccess: (data) => {
      setNotice(`Store "${data.seller.storeName}" submitted (${data.seller.status}).`);
      if (user && user.role === 'BUYER') {
        updateUser({ ...user, role: 'SELLER' });
      }
      queryClient.setQueryData(['seller', 'me', user?.id], data);
    },
    onError: (err) => {
      setFormError(err instanceof Error ? err.message : 'Unable to onboard seller');
    },
  });

  const updateMutation = useMutation({
    mutationFn: (payload: { storeName?: string; description?: string }) =>
      updateMySeller(accessToken!, payload),
    onSuccess: (data) => {
      setNotice('Store profile updated.');
      queryClient.setQueryData(['seller', 'me', user?.id], data);
    },
    onError: (err) => {
      setFormError(err instanceof Error ? err.message : 'Unable to update store profile');
    },
  });

  if (!hydrated) {
    return <main className="mx-auto max-w-2xl px-6 py-16 text-sm text-slate-400">Loading...</main>;
  }

  if (!user || !accessToken) {
    return (
      <main className="mx-auto max-w-xl px-6 py-16">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center">
          <h1 className="text-xl font-bold text-white">Seller Portal</h1>
          <p className="mt-2 text-sm text-slate-400">
            Please sign in to create or manage your MarketSphere vendor store.
          </p>
          <Link
            href="/login"
            className="mt-5 inline-block rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950"
          >
            Sign In
          </Link>
        </div>
      </main>
    );
  }

  const existingSeller = sellerQuery.data?.seller;

  function handleOnboard(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setNotice(null);

    const parsed = OnboardSellerSchema.safeParse({
      storeName,
      slug: slug || slugify(storeName),
      description: description || undefined,
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Invalid store fields');
      return;
    }

    onboardMutation.mutate(parsed.data);
  }

  function handleUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setNotice(null);

    updateMutation.mutate({
      ...(storeName.trim() ? { storeName: storeName.trim() } : {}),
      ...(description.trim() ? { description: description.trim() } : {}),
    });
  }

  return (
    <main className="mx-auto max-w-2xl px-6 py-14">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 shadow-xl">
        <h1 className="text-2xl font-bold text-white">
          {existingSeller ? 'Manage Your Storefront' : 'Seller Onboarding'}
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          {existingSeller
            ? `Store slug: ${existingSeller.slug} · Status: ${existingSeller.status}`
            : 'Launch your multi-vendor storefront. New stores enter PENDING review.'}
        </p>

        {existingSeller ? (
          <form onSubmit={handleUpdate} className="mt-6 space-y-4">
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-xs text-slate-300">
              <p>
                <strong>Store Name:</strong> {existingSeller.storeName}
              </p>
              <p className="mt-1">
                <strong>Approval Status:</strong> {existingSeller.status}
              </p>
            </div>

            <div>
              <label htmlFor="storeName" className="block text-xs font-medium text-slate-300">
                New Store Name
              </label>
              <input
                id="storeName"
                type="text"
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                placeholder={existingSeller.storeName}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label htmlFor="description" className="block text-xs font-medium text-slate-300">
                Description
              </label>
              <textarea
                id="description"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={existingSeller.description ?? 'Describe your catalog...'}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>

            {formError && <p className="text-xs text-rose-400">{formError}</p>}
            {notice && <p className="text-xs text-emerald-400">{notice}</p>}

            <button
              type="submit"
              disabled={updateMutation.isPending}
              className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
            >
              {updateMutation.isPending ? 'Saving...' : 'Update Store'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleOnboard} className="mt-6 space-y-4">
            <div>
              <label htmlFor="storeName" className="block text-xs font-medium text-slate-300">
                Store Name
              </label>
              <input
                id="storeName"
                type="text"
                required
                value={storeName}
                onChange={(e) => {
                  const next = e.target.value;
                  setStoreName(next);
                  setSlug(slugify(next));
                }}
                placeholder="Orion Craft Studio"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label htmlFor="slug" className="block text-xs font-medium text-slate-300">
                Store URL Slug
              </label>
              <input
                id="slug"
                type="text"
                required
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="orion-craft-studio"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label htmlFor="description" className="block text-xs font-medium text-slate-300">
                Store Description
              </label>
              <textarea
                id="description"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Curated electronics and artisan goods."
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>

            {formError && <p className="text-xs text-rose-400">{formError}</p>}
            {notice && <p className="text-xs text-emerald-400">{notice}</p>}

            <button
              type="submit"
              disabled={onboardMutation.isPending}
              className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
            >
              {onboardMutation.isPending ? 'Submitting...' : 'Submit Seller Application'}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
