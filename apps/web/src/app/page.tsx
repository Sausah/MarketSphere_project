import Link from 'next/link';

export default function HomePage() {
  return (
    <main className="mx-auto flex max-w-5xl flex-col px-6 py-14">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 shadow-xl">
        <span className="inline-flex items-center rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
          Phase 01 · Auth, RBAC & Seller Onboarding
        </span>
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-white">MarketSphere</h1>
        <p className="mt-2 max-w-2xl text-slate-300">
          Multi-vendor e-commerce marketplace with JWT authentication, refresh token rotation,
          role-based access control, and transactional seller onboarding.
        </p>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/register"
            className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
          >
            Create Account
          </Link>
          <Link
            href="/login"
            className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Sign In
          </Link>
          <Link
            href="/seller/onboarding"
            className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-200 hover:bg-slate-800"
          >
            Seller Onboarding
          </Link>
        </div>

        <div className="mt-10 grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <h2 className="text-sm font-semibold text-white">Identity & RBAC</h2>
            <p className="mt-1 text-xs text-slate-400">
              BUYER, SELLER, and ADMIN roles enforced on Express API middleware.
            </p>
            <code className="mt-3 block text-xs text-sky-300">/api/v1/auth/*</code>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <h2 className="text-sm font-semibold text-white">Seller Ownership</h2>
            <p className="mt-1 text-xs text-slate-400">
              Transactional store creation with unique slugs and owner checks.
            </p>
            <code className="mt-3 block text-xs text-sky-300">/api/v1/sellers/*</code>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <h2 className="text-sm font-semibold text-white">Admin Governance</h2>
            <p className="mt-1 text-xs text-slate-400">
              Review pending sellers and transition store approval status.
            </p>
            <code className="mt-3 block text-xs text-sky-300">/api/v1/admin/sellers</code>
          </div>
        </div>
      </div>
    </main>
  );
}
