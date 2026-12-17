'use client';

import { AskAssistantSchema, type AskAssistantResponse } from '@marketsphere/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { askAssistant, decideAssistantProposal, listAssistantProposals } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

export default function AssistantPage() {
  const queryClient = useQueryClient();
  const { user, tokens, hydrated } = useAuth();
  const accessToken = tokens?.accessToken;

  const [prompt, setPrompt] = useState('');
  const [orderId, setOrderId] = useState('');
  const [latestResponse, setLatestResponse] = useState<AskAssistantResponse | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const proposalsQuery = useQuery({
    queryKey: ['assistant', 'proposals', user?.id],
    queryFn: () => listAssistantProposals(accessToken!),
    enabled: Boolean(accessToken),
  });

  const askMutation = useMutation({
    mutationFn: (payload: { prompt: string; orderId?: string }) =>
      askAssistant(accessToken!, payload),
    onSuccess: (data) => {
      setLatestResponse(data);
      setPrompt('');
      void queryClient.invalidateQueries({ queryKey: ['assistant', 'proposals', user?.id] });
    },
    onError: (err) => {
      setFormError(err instanceof Error ? err.message : 'Assistant request failed');
    },
  });

  const decideMutation = useMutation({
    mutationFn: ({
      proposalId,
      decision,
    }: {
      proposalId: string;
      decision: 'APPROVED' | 'REJECTED';
    }) => decideAssistantProposal(accessToken!, proposalId, decision),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['assistant', 'proposals', user?.id] });
    },
  });

  if (!hydrated) {
    return <main className="mx-auto max-w-4xl px-6 py-16 text-sm text-slate-400">Loading...</main>;
  }

  if (!user || !accessToken) {
    return (
      <main className="mx-auto max-w-xl px-6 py-16">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center">
          <h1 className="text-xl font-bold text-white">MarketSphere AI Assistant</h1>
          <p className="mt-2 text-sm text-slate-400">
            Sign in to chat with the LangGraph assistant and track human-approved actions.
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

    const parsed = AskAssistantSchema.safeParse({
      prompt,
      ...(orderId.trim() ? { orderId: orderId.trim() } : {}),
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Invalid prompt');
      return;
    }
    askMutation.mutate(parsed.data);
  }

  return (
    <main className="mx-auto max-w-4xl space-y-8 px-6 py-12">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 shadow-xl">
        <h1 className="text-2xl font-bold text-white">MarketSphere AI Assistant</h1>
        <p className="mt-1 text-sm text-slate-400">
          Powered by LangGraph. Read-only queries answer immediately; consequential actions pause
          for explicit human ADMIN approval.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <textarea
            rows={3}
            required
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Ask for shopping advice or request a consequential action (e.g., Issue refund for order ord_123)..."
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          />
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="text"
              value={orderId}
              onChange={(e) => setOrderId(e.target.value)}
              placeholder="Optional Order ID"
              className="w-56 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
            <button
              type="submit"
              disabled={askMutation.isPending}
              className="rounded-lg bg-emerald-500 px-5 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
            >
              {askMutation.isPending ? 'Thinking...' : 'Run Assistant'}
            </button>
          </div>
          {formError && <p className="text-xs text-rose-400">{formError}</p>}
        </form>

        {latestResponse && (
          <div className="mt-6 rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-white">Intent: {latestResponse.intent}</span>
              <span className="rounded bg-sky-500/10 px-2 py-0.5 text-sky-300">
                {latestResponse.status}
                {latestResponse.degraded ? ' · Fallback Mode' : ''}
              </span>
            </div>
            <p className="mt-2 text-slate-300">{latestResponse.reply}</p>
          </div>
        )}
      </div>

      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 shadow-xl">
        <h2 className="text-xl font-bold text-white">Human-in-the-Loop Action Queue</h2>
        <p className="mt-1 text-xs text-slate-400">
          Consequential AI proposals require explicit human approval before execution.
        </p>

        <div className="mt-6 space-y-3">
          {proposalsQuery.data?.proposals.map((proposal) => (
            <div
              key={proposal.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-xs"
            >
              <div>
                <p className="font-semibold text-white">
                  {proposal.actionType} {proposal.targetId ? `· Target ${proposal.targetId}` : ''}
                </p>
                <p className="mt-1 text-slate-400">{proposal.prompt}</p>
                <p className="mt-1 text-slate-500">
                  Status: <span className="text-sky-300">{proposal.status}</span>
                </p>
              </div>

              {user.role === 'ADMIN' && proposal.status === 'PENDING_APPROVAL' && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={decideMutation.isPending}
                    onClick={() =>
                      decideMutation.mutate({ proposalId: proposal.id, decision: 'APPROVED' })
                    }
                    className="rounded-lg bg-emerald-500 px-3 py-1.5 font-semibold text-slate-950"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled={decideMutation.isPending}
                    onClick={() =>
                      decideMutation.mutate({ proposalId: proposal.id, decision: 'REJECTED' })
                    }
                    className="rounded-lg border border-rose-500/40 px-3 py-1.5 font-semibold text-rose-300"
                  >
                    Reject
                  </button>
                </div>
              )}
            </div>
          ))}

          {proposalsQuery.data?.proposals.length === 0 && (
            <p className="text-xs text-slate-400">No consequential AI proposals queued.</p>
          )}
        </div>
      </section>
    </main>
  );
}
