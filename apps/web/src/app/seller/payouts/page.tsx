'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { formatPriceCents, listSellerPayouts } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

export default function SellerPayoutsPage() {
  const { user, tokens, hydrated } = useAuth();
  const accessToken = tokens?.accessToken;

  const payoutsQuery = useQuery({
    queryKey: ['seller', 'payouts', user?.id],
    queryFn: () => listSellerPayouts(accessToken!),
    enabled: Boolean(accessToken && user?.role === 'SELLER'),
  });

  if (!hydrated) {
    return <main className="mx-auto max-w-5xl px-6 py-16 text-sm text-slate-400">Loading...</main>;
  }

  if (!user || !accessToken || user.role !== 'SELLER') {
    return (
      <main className="mx-auto max-w-xl px-6 py-16">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center">
          <h1 className="text-xl font-bold text-white">Seller Payouts</h1>
          <p className="mt-2 text-sm text-slate-400">
            Sign in with a SELLER account to inspect your earnings and payouts.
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

  const totalNetCents = payoutsQuery.data?.payouts.reduce((sum, p) => sum + p.netCents, 0) ?? 0;

  return (
    <main className="mx-auto max-w-5xl px-6 py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-white">Seller Payout Ledger</h1>
          <p className="mt-1 text-sm text-slate-400">
            90% net vendor payout calculated automatically upon verified payment settlement.
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-2 text-right">
          <span className="text-xs text-slate-400">Total Net Earnings</span>
          <p className="text-lg font-bold text-emerald-400">{formatPriceCents(totalNetCents)}</p>
        </div>
      </div>

      <div className="mt-8 space-y-3">
        {payoutsQuery.data?.payouts.map((payout) => (
          <div
            key={payout.id}
            className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-5 text-xs"
          >
            <div>
              <p className="font-semibold text-white">Vendor Order {payout.vendorOrderId}</p>
              <p className="mt-1 text-slate-400">
                Gross: {formatPriceCents(payout.grossCents)} · Platform Fee (10%):{' '}
                {formatPriceCents(payout.platformFeeCents)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-sm font-bold text-emerald-400">
                Net: {formatPriceCents(payout.netCents)}
              </p>
              <span className="text-sky-300">{payout.status}</span>
            </div>
          </div>
        ))}

        {payoutsQuery.data?.payouts.length === 0 && (
          <p className="text-sm text-slate-400">No payouts recorded yet.</p>
        )}
      </div>
    </main>
  );
}
