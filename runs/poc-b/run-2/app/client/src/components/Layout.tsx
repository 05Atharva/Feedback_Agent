import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { DashboardIcon, LogoMark, TagIcon, TargetIcon, TransactionsIcon } from './icons';

const links = [
  { to: '/', label: 'Dashboard', Icon: DashboardIcon, end: true },
  { to: '/transactions', label: 'Transactions', Icon: TransactionsIcon, end: false },
  { to: '/categories', label: 'Categories', Icon: TagIcon, end: false },
  { to: '/budgets', label: 'Budgets', Icon: TargetIcon, end: false },
];

export function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen md:pl-60">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-[70] focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:font-semibold">
        Skip to content
      </a>
      <header className="flex items-center gap-2 border-b border-slate-200 bg-white px-4 py-3 md:hidden">
        <LogoMark />
        <span className="text-lg font-bold tracking-tight">Ledgerly</span>
      </header>

      <nav
        data-testid="nav"
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 flex border-t border-slate-200 bg-white px-1 pb-[env(safe-area-inset-bottom)] shadow-[0_-2px_8px_rgba(15,23,42,0.06)] md:inset-y-0 md:left-0 md:right-auto md:w-60 md:flex-col md:gap-1 md:border-r md:border-t-0 md:px-3 md:py-5 md:shadow-none"
      >
        <div className="mb-6 hidden items-center gap-2.5 px-3 md:flex">
          <LogoMark />
          <span className="text-xl font-bold tracking-tight">Ledgerly</span>
        </div>
        {links.map(({ to, label, Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-2 text-[11px] font-semibold transition-colors md:flex-none md:flex-row md:justify-start md:gap-3 md:px-3 md:py-2.5 md:text-sm ${
                isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`
            }
          >
            <Icon />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl px-4 pb-28 pt-6 sm:px-6 md:pb-10 md:pt-8 lg:px-8">
        {children}
      </main>
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="page-title">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-600">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
