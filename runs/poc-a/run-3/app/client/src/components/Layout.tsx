import { Suspense, type ReactNode } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { LoadingBlock } from './ui';
import { BudgetsIcon, CategoriesIcon, DashboardIcon, TransactionsIcon } from './icons';

const LINKS: { to: string; label: string; icon: (p: { className?: string }) => ReactNode; end?: boolean }[] = [
  { to: '/', label: 'Dashboard', icon: DashboardIcon, end: true },
  { to: '/transactions', label: 'Transactions', icon: TransactionsIcon },
  { to: '/categories', label: 'Categories', icon: CategoriesIcon },
  { to: '/budgets', label: 'Budgets', icon: BudgetsIcon },
];

function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white" aria-hidden="true">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 17l5-6 4 3 7-9" />
        </svg>
      </span>
      <span className="text-lg font-semibold tracking-tight text-slate-900">Ledgerly</span>
    </div>
  );
}

export function Layout() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 md:flex-row">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[200] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-indigo-700 focus:shadow-lg"
      >
        Skip to content
      </a>

      <nav
        data-testid="nav"
        aria-label="Main"
        className="sticky top-0 z-40 border-b border-slate-200 bg-white md:static md:w-60 md:shrink-0 md:border-b-0 md:border-r"
      >
        <div className="md:sticky md:top-0">
          <div className="flex h-12 items-center px-4 md:h-16 md:px-5">
            <Brand />
          </div>
          <ul className="grid grid-cols-4 border-t border-slate-100 md:mt-2 md:border-t-0 md:block md:space-y-1 md:px-3">
            {LINKS.map(({ to, label, icon: Icon, end }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={end}
                  className={({ isActive }) =>
                    `flex flex-col items-center gap-1 px-1 py-1.5 text-xs font-medium transition-colors md:flex-row md:gap-3 md:rounded-lg md:px-3 md:py-2.5 md:text-sm ${
                      isActive ? 'text-indigo-700 md:bg-indigo-50' : 'text-slate-600 hover:text-slate-900 md:hover:bg-slate-100'
                    }`
                  }
                >
                  <Icon className="h-5 w-5" />
                  <span>{label}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      </nav>

      <main id="main" tabIndex={-1} className="mx-auto w-full min-w-0 max-w-6xl flex-1 px-4 pb-8 pt-6 sm:px-6 md:pb-12 md:pt-10 lg:px-8">
        <Suspense fallback={<LoadingBlock />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  );
}
