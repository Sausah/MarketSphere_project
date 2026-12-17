'use client';

import type { VendorOrderStatus } from '@marketsphere/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { formatPriceCents, listSellerOrders, updateVendorOrderStatus } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

const NEXT_STATUSES: Array<Exclude<VendorOrderStatus, 'PENDING' | 'CONFIRMED'>> = [
  'PACKED',
  'SHIPPED',
  'DELIVERED',
];

export default function SellerOrdersPage() {
  const queryClient = useQueryClient();
  const { user, tokens, hydrated } = useAuth();
  const accessToken = tokens?.accessToken;

  const ordersQuery = useQuery({
    queryKey: ['seller', 'orders', user?.id],
    queryFn: () => listSellerOrders(accessToken!),
    enabled: Boolean(accessToken && user?.role === 'SELLER'),
  });

  const statusMutation = useMutation({
    mutationFn: ({
      vendorOrderId,
      status,
    }: {
      vendorOrderId: string;
      status: Exclude<VendorOrderStatus, 'PENDING'>;
    }) => updateVendorOrderStatus(accessToken!, vendorOrderId, status),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['seller', 'orders', user?.id] });
    },
  });

  if (!hydrated) {
    return <main className="mx-auto max-w-5xl px-6 py-16 text-sm text-slate-400">Loading...</main>;
  }

  if (!user || !accessToken || user.role !== 'SELLER') {
    return (
      <main className="mx-auto max-w-xl px-6 py-16">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center">
          <h1 className="text-xl font-bold text-white">Seller Fulfillment</h1>
          <p className="mt-2 text-sm text-slate-400">
            Sign in as a SELLER to manage incoming vendor sub-orders.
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

  return (
    <main className="mx-auto max-w-5xl px-6 py-12">
      <h1 className="text-3xl font-bold text-white">Seller Fulfillment Queue</h1>
      <p className="mt-1 text-sm text-slate-400">
        Update fulfillment status on orders assigned to your storefront.
      </p>

      <div className="mt-8 space-y-4">
        {ordersQuery.data?.vendorOrders.map((vo) => (
          <div
            key={vo.id}
            className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 shadow-xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-white">Sub-Order {vo.id}</h2>
                <p className="text-xs text-slate-400">
                  Parent Order: {vo.orderId} · Subtotal: {formatPriceCents(vo.subtotalCents)} ·
                  Status: <span className="text-sky-300">{vo.status}</span>
                </p>
              </div>
              <div className="flex gap-2">
                {NEXT_STATUSES.map((status) => (
                  <button
                    key={status}
                    type="button"
                    disabled={vo.status === status || statusMutation.isPending}
                    onClick={() => statusMutation.mutate({ vendorOrderId: vo.id, status })}
                    className="rounded-lg border border-slate-700 px-3 py-1 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-40"
                  >
                    Mark {status}
                  </button>
                ))}
              </div>
            </div>

            <ul className="mt-3 space-y-1 text-xs text-slate-300">
              {vo.items.map((item) => (
                <li key={item.id}>
                  SKU {item.sku} — {item.productTitle} ({item.variantTitle}) × {item.quantity}
                </li>
              ))}
            </ul>
          </div>
        ))}

        {ordersQuery.data?.vendorOrders.length === 0 && (
          <p className="text-sm text-slate-400">No vendor sub-orders yet.</p>
        )}
      </div>
    </main>
  );
}
