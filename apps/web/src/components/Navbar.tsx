'use client';

import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';

export function Navbar() {
  const { user, clearSession } = useAuth();

  return (
    <header className="border-b border-slate-800 bg-slate-950/80 backdrop-blur">
      <nav className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
        <div className="flex items-center gap-6">
          <Link href="/" className="text-lg font-bold tracking-tight text-white">
            MarketSphere
          </Link>
          <div className="flex items-center gap-4 text-sm text-slate-300">
            <Link href="/catalog" className="hover:text-white">
              Catalog
            </Link>
            <Link href="/assistant" className="hover:text-white">
              AI Assistant
            </Link>
            <Link href="/cart" className="hover:text-white">
              Cart
            </Link>
            <Link href="/orders" className="hover:text-white">
              Orders
            </Link>
            <Link href="/disputes" className="hover:text-white">
              Disputes
            </Link>
            <Link href="/seller/onboarding" className="hover:text-white">
              Seller Portal
            </Link>
            <Link href="/seller/products" className="hover:text-white">
              My Products
            </Link>
            <Link href="/seller/orders" className="hover:text-white">
              Fulfillment
            </Link>
            <Link href="/seller/payouts" className="hover:text-white">
              Payouts
            </Link>
            <Link href="/seller/analytics" className="hover:text-white">
              Analytics
            </Link>
            <Link href="/admin/sellers" className="hover:text-white">
              Admin
            </Link>
          </div>
        </div>

        <div className="flex items-center gap-3 text-sm">
          {user ? (
            <>
              <span className="rounded-full border border-slate-700 bg-slate-900 px-3 py-1 text-xs text-slate-200">
                {user.fullName} · {user.role}
              </span>
              <button
                type="button"
                onClick={() => void clearSession()}
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
              >
                Sign out
              </button>
            </>
          ) : (
            <>
              <Link href="/login" className="text-slate-300 hover:text-white">
                Sign in
              </Link>
              <Link
                href="/register"
                className="rounded-lg bg-emerald-500 px-3 py-1.5 font-medium text-slate-950 hover:bg-emerald-400"
              >
                Get started
              </Link>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}
