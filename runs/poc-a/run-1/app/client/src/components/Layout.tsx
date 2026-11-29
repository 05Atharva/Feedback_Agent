import { Suspense, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { DashboardIcon, Logo, MenuIcon, ReceiptIcon, TagIcon, TargetIcon, CloseIcon } from './icons';

const links = [
  { to: '/', label: 'Dashboard', icon: DashboardIcon, end: true },
  { to: '/transactions', label: 'Transactions', icon: ReceiptIcon, end: false },
  { to: '/categories', label: 'Categories', icon: TagIcon, end: false },
  { to: '/budgets', label: 'Budgets', icon: TargetIcon, end: false },
];

function PageFallback() {
  return (
    <div role="status" aria-live="polite" className="animate-pulse space-y-4">
      <span className="sr-only">Loading page</span>
      <div className="h-8 w-48 rounded-lg bg-slate-200" />
      <div className="h-4 w-72 max-w-full rounded bg-slate-200" />
      <div className="h-64 rounded-xl bg-slate-200/70" />
    </div>
  );
}

export function Layout() {
  const [open, setOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 md:flex">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:shadow-lg"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-slate-200 bg-white px-4 md:hidden">
        <button
          type="button"
          aria-label="Open menu"
          aria-expanded={open}
          aria-controls="primary-nav"
          onClick={() => setOpen(true)}
          className="-ml-2 rounded-lg p-2 text-slate-700 hover:bg-slate-100"
        >
          <MenuIcon />
        </button>
        <div className="flex items-center gap-2 font-semibold">
          <Logo className="h-7 w-7" />
          Ledgerly
        </div>
      </header>

      {open && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 md:hidden"
          aria-hidden="true"
          onClick={() => setOpen(false)}
        />
      )}

      <aside
        className={`${
          open ? 'fixed inset-y-0 left-0 z-50 block w-72 shadow-xl' : 'hidden'
        } border-r border-slate-200 bg-white md:static md:z-20 md:block md:w-64 md:shrink-0 md:shadow-none`}
      >
        <div className="flex h-full flex-col md:sticky md:top-0 md:h-screen">
        <div className="flex h-16 items-center justify-between px-5">
          <div className="flex items-center gap-2.5 text-lg font-semibold tracking-tight">
            <Logo />
            Ledgerly
          </div>
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setOpen(false)}
            className="rounded-lg p-2 text-slate-700 hover:bg-slate-100 md:hidden"
          >
            <CloseIcon />
          </button>
        </div>
        <nav id="primary-nav" data-testid="nav" aria-label="Main" className="flex-1 px-3 py-2">
          <ul className="space-y-1">
            {links.map(({ to, label, icon: Icon, end }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={end}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-indigo-50 text-indigo-800 ring-1 ring-inset ring-indigo-100'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                    }`
                  }
                >
                  <Icon />
                  <span>{label}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <p className="px-5 py-4 text-xs text-slate-600">Personal finance, kept simple.</p>
        </div>
      </aside>

      <main id="main" tabIndex={-1} className="min-w-0 md:flex-1">
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 md:px-8 md:py-8">
          <Suspense fallback={<PageFallback />}>
            <Outlet />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
