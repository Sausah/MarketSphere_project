'use client';

import { CheckoutSchema } from '@marketsphere/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import {
  checkoutOrder,
  formatPriceCents,
  getCart,
  removeCartItem,
  updateCartItem,
} from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

export default function CartPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, tokens, hydrated } = useAuth();
  const accessToken = tokens?.accessToken;

  const idempotencyKeyRef = useRef<string>(crypto.randomUUID());
  const [fullName, setFullName] = useState('');
  const [line1, setLine1] = useState('');
  const [city, setCity] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [country, setCountry] = useState('US');
  const [formError, setFormError] = useState<string | null>(null);

  const cartQuery = useQuery({
    queryKey: ['cart', user?.id],
    queryFn: () => getCart(accessToken!),
    enabled: Boolean(accessToken),
  });

  const updateQtyMutation = useMutation({
    mutationFn: ({ itemId, quantity }: { itemId: string; quantity: number }) =>
      updateCartItem(accessToken!, itemId, quantity),
    onSuccess: (data) => {
      queryClient.setQueryData(['cart', user?.id], data);
    },
  });

  const removeMutation = useMutation({
    mutationFn: (itemId: string) => removeCartItem(accessToken!, itemId),
    onSuccess: (data) => {
      queryClient.setQueryData(['cart', user?.id], data);
    },
  });

  const checkoutMutation = useMutation({
    mutationFn: (payload: Parameters<typeof checkoutOrder>[2]) =>
      checkoutOrder(accessToken!, idempotencyKeyRef.current, payload),
    onSuccess: () => {
      idempotencyKeyRef.current = crypto.randomUUID();
      void queryClient.invalidateQueries({ queryKey: ['cart', user?.id] });
      void queryClient.invalidateQueries({ queryKey: ['orders', user?.id] });
      router.push('/orders');
    },
    onError: (err) => {
      setFormError(err instanceof Error ? err.message : 'Checkout failed');
    },
  });

  if (!hydrated) {
    return <main className="mx-auto max-w-5xl px-6 py-16 text-sm text-slate-400">Loading...</main>;
  }

  if (!user || !accessToken) {
    return (
      <main className="mx-auto max-w-xl px-6 py-16">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center">
          <h1 className="text-xl font-bold text-white">Shopping Cart</h1>
          <p className="mt-2 text-sm text-slate-400">Please sign in to view your cart.</p>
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

  const cart = cartQuery.data?.cart;

  function handleCheckout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const parsed = CheckoutSchema.safeParse({
      shippingAddress: { fullName, line1, city, postalCode, country },
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Invalid shipping address');
      return;
    }

    checkoutMutation.mutate(parsed.data);
  }

  return (
    <main className="mx-auto max-w-5xl px-6 py-12">
      <h1 className="text-3xl font-bold text-white">Your Shopping Cart</h1>

      {cart && cart.items.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center">
          <p className="text-sm text-slate-400">Your cart is empty.</p>
          <Link
            href="/catalog"
            className="mt-4 inline-block rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950"
          >
            Browse Catalog
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid gap-8 lg:grid-cols-3">
          <div className="space-y-3 lg:col-span-2">
            {cart?.items.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-5"
              >
                <div>
                  <Link
                    href={`/catalog/${item.productSlug}`}
                    className="font-semibold text-white hover:text-emerald-300"
                  >
                    {item.productTitle}
                  </Link>
                  <p className="text-xs text-slate-400">
                    {item.variantTitle} · SKU {item.sku} · Sold by {item.sellerStoreName}
                  </p>
                  <p className="mt-1 text-xs text-emerald-400">
                    {formatPriceCents(item.unitPriceCents)} each · Total{' '}
                    {formatPriceCents(item.lineTotalCents)}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={item.quantity <= 1 || updateQtyMutation.isPending}
                    onClick={() =>
                      updateQtyMutation.mutate({ itemId: item.id, quantity: item.quantity - 1 })
                    }
                    className="rounded border border-slate-700 px-2.5 py-1 text-xs text-white disabled:opacity-40"
                  >
                    -
                  </button>
                  <span className="text-sm text-white">{item.quantity}</span>
                  <button
                    type="button"
                    disabled={item.quantity >= item.availableStock || updateQtyMutation.isPending}
                    onClick={() =>
                      updateQtyMutation.mutate({ itemId: item.id, quantity: item.quantity + 1 })
                    }
                    className="rounded border border-slate-700 px-2.5 py-1 text-xs text-white disabled:opacity-40"
                  >
                    +
                  </button>
                  <button
                    type="button"
                    onClick={() => removeMutation.mutate(item.id)}
                    className="ml-2 text-xs text-rose-400 hover:underline"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>

          <form
            onSubmit={handleCheckout}
            className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-6"
          >
            <h2 className="text-lg font-semibold text-white">Idempotent Checkout</h2>
            <p className="text-sm text-slate-300">
              Subtotal:{' '}
              <strong className="text-emerald-400">
                {formatPriceCents(cart?.subtotalCents ?? 0)}
              </strong>
            </p>

            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Recipient Full Name"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
            <input
              type="text"
              required
              value={line1}
              onChange={(e) => setLine1(e.target.value)}
              placeholder="Street Address"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="City"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
              <input
                type="text"
                required
                value={postalCode}
                onChange={(e) => setPostalCode(e.target.value)}
                placeholder="Postal Code"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <input
              type="text"
              required
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              placeholder="Country"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />

            {formError && <p className="text-xs text-rose-400">{formError}</p>}

            <button
              type="submit"
              disabled={!cart || cart.items.length === 0 || checkoutMutation.isPending}
              className="w-full rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-40"
            >
              {checkoutMutation.isPending ? 'Placing Order...' : 'Place Order'}
            </button>
          </form>
        </div>
      )}
    </main>
  );
}
