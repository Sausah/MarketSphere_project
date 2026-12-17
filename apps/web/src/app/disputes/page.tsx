'use client';

import { DISPUTE_REASONS, OpenDisputeSchema, type DisputeReason } from '@marketsphere/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { formatPriceCents, listDisputes, openDispute, resolveDispute } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

export default function DisputesPage() {
  const queryClient = useQueryClient();
  const { user, tokens, hydrated } = useAuth();
  const accessToken = tokens?.accessToken;

  const [vendorOrderId, setVendorOrderId] = useState('');
  const [reason, setReason] = useState<DisputeReason>('DAMAGED_ITEM');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const voId = params.get('vendorOrderId');
    if (voId) setVendorOrderId(voId);
  }, []);

  const disputesQuery = useQuery({
    queryKey: ['disputes', user?.id],
    queryFn: () => listDisputes(accessToken!),
    enabled: Boolean(accessToken),
  });

  const openMutation = useMutation({
    mutationFn: (payload: { vendorOrderId: string; reason: DisputeReason; description: string }) =>
      openDispute(accessToken!, payload),
    onSuccess: () => {
      setVendorOrderId('');
      setDescription('');
      setFormError(null);
      void queryClient.invalidateQueries({ queryKey: ['disputes', user?.id] });
    },
    onError: (err) => {
      setFormError(err instanceof Error ? err.message : 'Unable to open dispute');
    },
  });

  const resolveMutation = useMutation({
    mutationFn: ({
      disputeId,
      decision,
    }: {
      disputeId: string;
      decision: 'APPROVED_REFUND' | 'REJECTED';
    }) =>
      resolveDispute(accessToken!, disputeId, {
        decision,
        resolutionNote:
          decision === 'APPROVED_REFUND'
            ? 'Refund approved by marketplace administrator.'
            : 'Dispute rejected after review.',
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['disputes', user?.id] });
    },
  });

  if (!hydrated) {
    return <main className="mx-auto max-w-4xl px-6 py-16 text-sm text-slate-400">Loading...</main>;
  }

  if (!user || !accessToken) {
    return (
      <main className="mx-auto max-w-xl px-6 py-16">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center">
          <h1 className="text-xl font-bold text-white">Disputes & Refunds</h1>
          <p className="mt-2 text-sm text-slate-400">
            Sign in to submit or review order dispute requests.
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

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const parsed = OpenDisputeSchema.safeParse({ vendorOrderId, reason, description });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Invalid dispute input');
      return;
    }
    openMutation.mutate(parsed.data);
  }

  return (
    <main className="mx-auto max-w-4xl space-y-8 px-6 py-12">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 shadow-xl">
        <h1 className="text-2xl font-bold text-white">Disputes & Refund Requests</h1>
        <p className="mt-1 text-sm text-slate-400">
          Open a vendor sub-order dispute or track administrative resolution.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              required
              value={vendorOrderId}
              onChange={(e) => setVendorOrderId(e.target.value)}
              placeholder="Vendor Sub-Order ID (vo_...)"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value as DisputeReason)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            >
              {DISPUTE_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <textarea
            rows={3}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe the issue in detail (min 10 characters)..."
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          />
          {formError && <p className="text-xs text-rose-400">{formError}</p>}
          <button
            type="submit"
            disabled={openMutation.isPending}
            className="rounded-lg bg-emerald-500 px-5 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
          >
            {openMutation.isPending ? 'Submitting...' : 'Submit Dispute'}
          </button>
        </form>
      </div>

      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 shadow-xl">
        <h2 className="text-xl font-bold text-white">Dispute Cases</h2>
        <div className="mt-6 space-y-3">
          {disputesQuery.data?.disputes.map((dispute) => (
            <div
              key={dispute.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-xs"
            >
              <div>
                <p className="font-semibold text-white">
                  {dispute.reason} · Vendor Order {dispute.vendorOrderId}
                </p>
                <p className="mt-1 text-slate-300">{dispute.description}</p>
                <p className="mt-1 text-slate-500">
                  Amount: {formatPriceCents(dispute.refundAmountCents)} · Status:{' '}
                  <span className="text-sky-300">{dispute.status}</span>
                </p>
              </div>

              {user.role === 'ADMIN' &&
                (dispute.status === 'OPEN' || dispute.status === 'UNDER_REVIEW') && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={resolveMutation.isPending}
                      onClick={() =>
                        resolveMutation.mutate({
                          disputeId: dispute.id,
                          decision: 'APPROVED_REFUND',
                        })
                      }
                      className="rounded-lg bg-emerald-500 px-3 py-1.5 font-semibold text-slate-950"
                    >
                      Approve Refund
                    </button>
                    <button
                      type="button"
                      disabled={resolveMutation.isPending}
                      onClick={() =>
                        resolveMutation.mutate({
                          disputeId: dispute.id,
                          decision: 'REJECTED',
                        })
                      }
                      className="rounded-lg border border-rose-500/40 px-3 py-1.5 font-semibold text-rose-300"
                    >
                      Reject
                    </button>
                  </div>
                )}
            </div>
          ))}
          {disputesQuery.data?.disputes.length === 0 && (
            <p className="text-xs text-slate-400">No disputes recorded.</p>
          )}
        </div>
      </section>
    </main>
  );
}
