import { Suspense } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import type { ReactNode } from 'react';
import { LoadingBlock } from './Spinner';
import { DashboardIcon, LogoIcon, ReceiptIcon, TagIcon, TargetIcon } from './icons';

const links: { to: string; label: string; icon: ReactNode; end?: boolean }[] = [
  { to: '/', label: 'Dashboard', icon: <DashboardIcon />, end: true },
  { to: '/transactions', label: 'Transactions', icon: <ReceiptIcon /> },
  { to: '/categories', label: 'Categories', icon: <TagIcon /> },
  { to: '/budgets', label: 'Budgets', icon: <TargetIcon /> },
];

export function Layout() {
  return (
    <div id="app-shell" className="min-h-screen bg-slate-50 text-slate-900 md:flex">
      <aside className="sticky top-0 z-30 border-b border-slate-200 bg-white md:static md:w-60 md:shrink-0 md:border-b-0 md:border-r">
      <div className="md:sticky md:top-0">
        <div className="flex h-14 items-center gap-2.5 px-4 md:h-16 md:px-6">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-600 text-white">
            <LogoIcon width={18} height={18} />
          </span>
          <span className="text-lg font-semibold tracking-tight">Ledgerly</span>
        </div>
        <nav data-testid="nav" aria-label="Main" className="px-2 pb-2 md:px-3 md:pt-2">
          <ul className="grid grid-cols-4 gap-1 md:grid-cols-1">
            {links.map((l) => (
              <li key={l.to}>
                <NavLink
                  to={l.to}
                  end={l.end}
                  className={({ isActive }) =>
                    `flex flex-col items-center gap-0.5 rounded-lg px-1 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 md:flex-row md:gap-3 md:px-3 md:py-2.5 md:text-sm ${
                      isActive ? 'bg-accent-50 text-accent-700' : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                    }`
                  }
                >
                  {l.icon}
                  <span>{l.label}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      </aside>
      <main className="min-w-0 md:flex-1">
        <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 md:py-10 lg:px-8">
          <Suspense fallback={<LoadingBlock label="Loading page..." />}>
            <Outlet />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
