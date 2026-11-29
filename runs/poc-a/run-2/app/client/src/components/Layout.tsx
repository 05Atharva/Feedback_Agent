import { Suspense } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { LoadingState } from "./Feedback";
import type { ReactNode } from "react";
import { DashboardIcon, LogoMark, ReceiptIcon, TagIcon, TargetIcon } from "./Icons";

const links: { to: string; label: string; icon: ReactNode; end?: boolean }[] = [
  { to: "/", label: "Dashboard", icon: <DashboardIcon />, end: true },
  { to: "/transactions", label: "Transactions", icon: <ReceiptIcon /> },
  { to: "/categories", label: "Categories", icon: <TagIcon /> },
  { to: "/budgets", label: "Budgets", icon: <TargetIcon /> },
];

export function Layout() {
  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900 md:flex">
      <header className="flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3 md:hidden">
        <LogoMark width={28} height={28} />
        <span className="text-lg font-bold tracking-tight">Ledgerly</span>
      </header>

      <aside className="md:w-64 md:shrink-0 md:border-r md:border-slate-200 md:bg-white">
        <div className="md:sticky md:top-0">
        <div className="hidden items-center gap-3 px-6 py-6 md:flex">
          <LogoMark />
          <div>
            <p className="text-lg font-bold leading-tight tracking-tight">Ledgerly</p>
            <p className="text-xs text-slate-600">Personal finance</p>
          </div>
        </div>
        <nav
          data-testid="nav"
          aria-label="Main"
          className="fixed inset-x-0 bottom-0 z-30 flex border-t border-slate-200 bg-white/95 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur md:static md:block md:space-y-1 md:border-0 md:bg-transparent md:px-3 md:pb-0"
        >
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={l.end}
              className={({ isActive }) =>
                `flex flex-1 flex-col items-center gap-1 rounded-lg px-2 py-2 text-xs font-medium transition-colors md:flex-none md:flex-row md:gap-3 md:px-3 md:py-2.5 md:text-sm ${
                  isActive
                    ? "text-indigo-700 md:bg-indigo-50"
                    : "text-slate-600 hover:text-slate-900 md:hover:bg-slate-100"
                }`
              }
            >
              {l.icon}
              <span>{l.label}</span>
            </NavLink>
          ))}
        </nav>
        </div>
      </aside>

      <main className="min-w-0 flex-1 px-4 pb-28 pt-6 md:px-10 md:py-10 md:pb-10">
        <div className="mx-auto w-full max-w-6xl">
          <Suspense fallback={<LoadingState label="Loading…" />}>
            <Outlet />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
