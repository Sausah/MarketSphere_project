'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { formatPriceCents, getSellerAnalytics } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

export default function SellerAnalyticsPage() {
  const { user, tokens, hydrated } = useAuth();
  const accessToken = tokens?.accessToken;

  const analyticsQuery = useQuery({
    queryKey: ['seller', 'analytics', user?.id],
    queryFn: () => getSellerAnalytics(accessToken!),
    enabled: Boolean(accessToken && user?.role === 'SELLER'),
  });

  if (!hydrated) {
    return <main className="mx-auto max-w-5xl px-6 py-16 text-sm text-slate-400">Loading...</main>;
  }

  if (!user || !accessToken || user.role !== 'SELLER') {
    return (
      <main className="mx-auto max-w-xl px-6 py-16">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center">
          <h1 className="text-xl font-bold text-white">Seller Analytics</h1>
          <p className="mt-2 text-sm text-slate-400">
            Sign in with a SELLER account to view storefront metrics and low-stock alerts.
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

  const stats = analyticsQuery.data?.analytics;

  return (
    <main className="mx-auto max-w-5xl space-y-8 px-6 py-12">
      <div>
        <h1 className="text-3xl font-bold text-white">Seller Analytics</h1>
        <p className="mt-1 text-sm text-slate-400">
          {stats ? `${stats.storeName} performance overview` : 'Loading storefront metrics...'}
        </p>
      </div>

      {stats && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
              <p className="text-xs text-slate-400">Gross Revenue</p>
              <p className="mt-2 text-2xl font-bold text-emerald-400">
                {formatPriceCents(stats.grossRevenueCents)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
              <p className="text-xs text-slate-400">Net Payouts (Pending)</p>
              <p className="mt-2 text-2xl font-bold text-white">
                {formatPriceCents(stats.netPayoutCents)}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Pending: {formatPriceCents(stats.pendingPayoutCents)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
              <p className="text-xs text-slate-400">Vendor Orders</p>
              <p className="mt-2 text-2xl font-bold text-white">{stats.totalVendorOrders}</p>
              <p className="mt-1 text-xs text-slate-400">Delivered: {stats.deliveredOrders}</p>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
              <p className="text-xs text-slate-400">Rating & Catalog</p>
              <p className="mt-2 text-2xl font-bold text-amber-400">
                {stats.averageRating} ★ ({stats.totalReviews})
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Active Products: {stats.activeProducts} / {stats.totalProducts}
              </p>
            </div>
          </div>

          <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
            <h2 className="text-lg font-semibold text-white">Low-Stock Inventory Alerts (≤ 5)</h2>
            <div className="mt-4 space-y-2">
              {stats.lowStockVariants.map((item) => (
                <div
                  key={item.variantId}
                  className="flex items-center justify-between rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-xs"
                >
                  <div>
                    <span className="font-semibold text-white">{item.productTitle}</span> ·{' '}
                    <span className="text-slate-400">SKU {item.sku}</span>
                  </div>
                  <span className="font-semibold text-amber-300">
                    {item.availableStock} available
                  </span>
                </div>
              ))}
              {stats.lowStockVariants.length === 0 && (
                <p className="text-xs text-slate-400">All SKUs have healthy stock levels.</p>
              )}
            </div>
          </section>
        </>
      )}
    </main>
  );
}
