'use client';

import type { SellerStatus } from '@marketsphere/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import {
  formatPriceCents,
  getAdminAnalytics,
  listAdminAuditLogs,
  listAdminPayouts,
  listAdminSellers,
  settleAdminPayout,
  updateAdminSellerStatus,
} from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

export default function AdminSellersPage() {
  const queryClient = useQueryClient();
  const { user, tokens, hydrated } = useAuth();
  const accessToken = tokens?.accessToken;

  const analyticsQuery = useQuery({
    queryKey: ['admin', 'analytics'],
    queryFn: () => getAdminAnalytics(accessToken!),
    enabled: Boolean(accessToken && user?.role === 'ADMIN'),
  });

  const sellersQuery = useQuery({
    queryKey: ['admin', 'sellers'],
    queryFn: () => listAdminSellers(accessToken!),
    enabled: Boolean(accessToken && user?.role === 'ADMIN'),
  });

  const payoutsQuery = useQuery({
    queryKey: ['admin', 'payouts'],
    queryFn: () => listAdminPayouts(accessToken!),
    enabled: Boolean(accessToken && user?.role === 'ADMIN'),
  });

  const auditLogsQuery = useQuery({
    queryKey: ['admin', 'audit-logs'],
    queryFn: () => listAdminAuditLogs(accessToken!, 20),
    enabled: Boolean(accessToken && user?.role === 'ADMIN'),
  });

  const statusMutation = useMutation({
    mutationFn: ({
      sellerId,
      status,
    }: {
      sellerId: string;
      status: Extract<SellerStatus, 'APPROVED' | 'SUSPENDED'>;
    }) => updateAdminSellerStatus(accessToken!, sellerId, { status }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin'] });
    },
  });

  const settleMutation = useMutation({
    mutationFn: (payoutId: string) => settleAdminPayout(accessToken!, payoutId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin'] });
    },
  });

  if (!hydrated) {
    return <main className="mx-auto max-w-4xl px-6 py-16 text-sm text-slate-400">Loading...</main>;
  }

  if (!user || user.role !== 'ADMIN') {
    return (
      <main className="mx-auto max-w-xl px-6 py-16">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center">
          <h1 className="text-xl font-bold text-white">Admin Governance Console</h1>
          <p className="mt-2 text-sm text-slate-400">
            This console requires an authenticated ADMIN account.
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

  const platformStats = analyticsQuery.data?.analytics;

  return (
    <main className="mx-auto max-w-5xl space-y-8 px-6 py-14">
      {platformStats && (
        <section className="grid gap-4 sm:grid-cols-4">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
            <p className="text-xs text-slate-400">Platform GMV</p>
            <p className="mt-1 text-xl font-bold text-emerald-400">
              {formatPriceCents(platformStats.gmvCents)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
            <p className="text-xs text-slate-400">Platform Fees (10%)</p>
            <p className="mt-1 text-xl font-bold text-white">
              {formatPriceCents(platformStats.platformFeeRevenueCents)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
            <p className="text-xs text-slate-400">Active Products / Orders</p>
            <p className="mt-1 text-xl font-bold text-white">
              {platformStats.totalActiveProducts} / {platformStats.totalOrders}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
            <p className="text-xs text-slate-400">Pending AI Approvals</p>
            <p className="mt-1 text-xl font-bold text-amber-300">
              {platformStats.pendingAiProposals}
            </p>
          </div>
        </section>
      )}

      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 shadow-xl">
        <h1 className="text-2xl font-bold text-white">Seller Governance Console</h1>
        <p className="mt-1 text-sm text-slate-400">
          Approve pending vendor applications or suspend non-compliant storefronts.
        </p>

        <div className="mt-6 space-y-3">
          {sellersQuery.data?.sellers.map((seller) => (
            <div
              key={seller.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4"
            >
              <div>
                <h2 className="text-sm font-semibold text-white">{seller.storeName}</h2>
                <p className="text-xs text-slate-400">
                  Slug: {seller.slug} · Status:{' '}
                  <span className="text-sky-300">{seller.status}</span>
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => statusMutation.mutate({ sellerId: seller.id, status: 'APPROVED' })}
                  disabled={seller.status === 'APPROVED' || statusMutation.isPending}
                  className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 disabled:opacity-40"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() =>
                    statusMutation.mutate({ sellerId: seller.id, status: 'SUSPENDED' })
                  }
                  disabled={seller.status === 'SUSPENDED' || statusMutation.isPending}
                  className="rounded-lg border border-rose-500/40 px-3 py-1.5 text-xs font-semibold text-rose-300 disabled:opacity-40"
                >
                  Suspend
                </button>
              </div>
            </div>
          ))}
          {sellersQuery.data?.sellers.length === 0 && (
            <p className="text-sm text-slate-400">No seller profiles registered yet.</p>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 shadow-xl">
        <h2 className="text-xl font-bold text-white">Payout Settlement</h2>
        <div className="mt-6 space-y-3">
          {payoutsQuery.data?.payouts.map((payout) => (
            <div
              key={payout.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-xs"
            >
              <div>
                <p className="font-semibold text-white">{payout.sellerStoreName}</p>
                <p className="text-slate-400">
                  Net: {formatPriceCents(payout.netCents)} · Fee:{' '}
                  {formatPriceCents(payout.platformFeeCents)} · Status:{' '}
                  <span className="text-sky-300">{payout.status}</span>
                </p>
              </div>
              <button
                type="button"
                disabled={payout.status === 'PAID' || settleMutation.isPending}
                onClick={() => settleMutation.mutate(payout.id)}
                className="rounded-lg bg-emerald-500 px-3 py-1.5 font-semibold text-slate-950 disabled:opacity-40"
              >
                {payout.status === 'PAID' ? 'Settled' : 'Mark Paid'}
              </button>
            </div>
          ))}
          {payoutsQuery.data?.payouts.length === 0 && (
            <p className="text-sm text-slate-400">No payouts queued.</p>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 shadow-xl">
        <h2 className="text-xl font-bold text-white">Governance Audit Trail</h2>
        <div className="mt-4 space-y-2">
          {auditLogsQuery.data?.auditLogs.map((log) => (
            <div
              key={log.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/60 px-4 py-2.5 text-xs"
            >
              <div>
                <span className="font-semibold text-emerald-300">{log.action}</span> ·{' '}
                <span className="text-slate-300">
                  {log.entityType} ({log.entityId})
                </span>
              </div>
              <span className="text-slate-500">Actor: {log.actorUserId}</span>
            </div>
          ))}
          {auditLogsQuery.data?.auditLogs.length === 0 && (
            <p className="text-xs text-slate-400">No audit events recorded yet.</p>
          )}
        </div>
      </div>
    </main>
  );
}
