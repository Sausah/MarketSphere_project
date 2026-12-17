'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import {
  createPaymentIntent,
  formatPriceCents,
  listBuyerOrders,
  simulateSandboxPayment,
} from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

export default function OrdersPage() {
  const queryClient = useQueryClient();
  const { user, tokens, hydrated } = useAuth();
  const accessToken = tokens?.accessToken;
  const [paymentStatusByOrder, setPaymentStatusByOrder] = useState<Record<string, string>>({});

  const ordersQuery = useQuery({
    queryKey: ['orders', user?.id],
    queryFn: () => listBuyerOrders(accessToken!),
    enabled: Boolean(accessToken),
  });

  const payMutation = useMutation({
    mutationFn: async ({
      orderId,
      outcome,
    }: {
      orderId: string;
      outcome: 'succeeded' | 'failed';
    }) => {
      const { paymentIntent } = await createPaymentIntent(accessToken!, orderId);
      const settled = await simulateSandboxPayment(accessToken!, paymentIntent.id, outcome);
      return { orderId, status: settled.paymentIntent.status };
    },
    onSuccess: ({ orderId, status }) => {
      setPaymentStatusByOrder((prev) => ({ ...prev, [orderId]: status }));
      void queryClient.invalidateQueries({ queryKey: ['orders', user?.id] });
    },
  });

  if (!hydrated) {
    return <main className="mx-auto max-w-5xl px-6 py-16 text-sm text-slate-400">Loading...</main>;
  }

  if (!user || !accessToken) {
    return (
      <main className="mx-auto max-w-xl px-6 py-16">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center">
          <h1 className="text-xl font-bold text-white">Your Orders</h1>
          <p className="mt-2 text-sm text-slate-400">Sign in to inspect your order history.</p>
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

  return (
    <main className="mx-auto max-w-5xl px-6 py-12">
      <h1 className="text-3xl font-bold text-white">Order History</h1>
      <p className="mt-1 text-sm text-slate-400">
        Multi-vendor orders split per seller fulfillment stream with sandbox payment settlement.
      </p>

      <div className="mt-8 space-y-6">
        {ordersQuery.data?.orders.map((order) => {
          const paymentStatus = paymentStatusByOrder[order.id];
          return (
            <div
              key={order.id}
              className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 shadow-xl"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-4">
                <div>
                  <h2 className="text-sm font-semibold text-white">Order {order.id}</h2>
                  <p className="text-xs text-slate-400">
                    Ship to: {order.shippingAddress.fullName}, {order.shippingAddress.city}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {order.status !== 'CANCELLED' && paymentStatus !== 'SUCCEEDED' && (
                    <button
                      type="button"
                      disabled={payMutation.isPending}
                      onClick={() =>
                        payMutation.mutate({ orderId: order.id, outcome: 'succeeded' })
                      }
                      className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-40"
                    >
                      Pay (Sandbox)
                    </button>
                  )}
                  <div className="text-right">
                    <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-0.5 text-xs text-sky-300">
                      {order.status}
                      {paymentStatus ? ` · Payment ${paymentStatus}` : ''}
                    </span>
                    <p className="mt-1 text-sm font-bold text-emerald-400">
                      {formatPriceCents(order.totalCents)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-4 space-y-3">
                {order.vendorOrders.map((vo) => (
                  <div
                    key={vo.id}
                    className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-xs"
                  >
                    <div className="flex items-center justify-between font-medium text-slate-200">
                      <span>Vendor: {vo.sellerStoreName}</span>
                      <div className="flex items-center gap-3">
                        <span className="text-sky-300">
                          {vo.status} · {formatPriceCents(vo.subtotalCents)}
                        </span>
                        {vo.status !== 'CANCELLED' && (
                          <Link
                            href={`/disputes?vendorOrderId=${encodeURIComponent(vo.id)}`}
                            className="text-amber-300 hover:underline"
                          >
                            Dispute
                          </Link>
                        )}
                      </div>
                    </div>
                    <ul className="mt-2 space-y-1 text-slate-400">
                      {vo.items.map((item) => (
                        <li key={item.id}>
                          {item.productTitle} ({item.variantTitle}) × {item.quantity} —{' '}
                          {formatPriceCents(item.lineTotalCents)}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          );
        })}

        {ordersQuery.data?.orders.length === 0 && (
          <p className="text-sm text-slate-400">You have not placed any orders yet.</p>
        )}
      </div>
    </main>
  );
}
