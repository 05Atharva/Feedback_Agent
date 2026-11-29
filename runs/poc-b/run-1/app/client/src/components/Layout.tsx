import { Suspense } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { PageLoading } from './Spinner';
import { BudgetsIcon, CategoriesIcon, DashboardIcon, LogoIcon, TransactionsIcon } from './icons';

const links = [
  { to: '/', label: 'Dashboard', icon: DashboardIcon, end: true },
  { to: '/transactions', label: 'Transactions', icon: TransactionsIcon, end: false },
  { to: '/categories', label: 'Categories', icon: CategoriesIcon, end: false },
  { to: '/budgets', label: 'Budgets', icon: BudgetsIcon, end: false },
];

export function Layout() {
  return (
    <div className="min-h-screen bg-slate-50 md:flex">
      <a
        href="#main"
        className="sr-only z-50 rounded bg-white px-3 py-2 text-sm font-medium text-indigo-700 focus:not-sr-only focus:absolute focus:left-2 focus:top-2"
      >
        Skip to content
      </a>
      <aside className="border-b border-slate-200 bg-white md:w-60 md:shrink-0 md:border-b-0 md:border-r">
        <div className="md:sticky md:top-0">
        <div className="flex items-center gap-2.5 px-4 py-3 md:px-6 md:py-6">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <LogoIcon />
          </span>
          <span className="text-lg font-bold tracking-tight text-slate-900">Ledgerly</span>
        </div>
        <nav data-testid="nav" aria-label="Main" className="flex gap-1 px-2 pb-2 md:flex-col md:px-3 md:pb-0">
          {links.map(({ to, label, icon: IconC, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex flex-1 flex-col items-center gap-1 rounded-lg px-2 py-2 text-xs font-medium md:flex-none md:flex-row md:gap-3 md:px-3 md:py-2.5 md:text-sm ${
                  isActive ? 'bg-indigo-50 text-indigo-700' : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`
              }
            >
              <IconC />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        </div>
      </aside>
      <main id="main" tabIndex={-1} className="min-w-0 flex-1 px-4 py-6 outline-none sm:px-6 md:px-10 md:py-10">
        <div className="mx-auto max-w-6xl">
          <Suspense fallback={<PageLoading />}>
            <Outlet />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
