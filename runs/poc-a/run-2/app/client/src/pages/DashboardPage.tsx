import { useCallback, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { ArrowDownIcon, ArrowUpIcon, ScaleIcon } from "../components/Icons";
import { SpendingDonut, TrendChart } from "../components/Charts";
import { EmptyState } from "../components/EmptyState";
import { Card, CategoryDot, ErrorBanner, LoadingState, PageHeader } from "../components/Feedback";
import { MonthPicker } from "../components/MonthPicker";
import { OverBudgetBadge, ProgressBar } from "../components/ProgressBar";
import { useQuery } from "../hooks/useQuery";
import { currentMonth, monthLabel } from "../lib/dates";
import { formatCents } from "../lib/money";

function StatCard(props: { label: string; testId: string; value: string; icon: ReactNode; tone: string; valueClass?: string }) {
  return (
    <Card className="flex items-center gap-4">
      <span className={`inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${props.tone}`}>{props.icon}</span>
      <div className="min-w-0">
        <p className="text-sm font-medium text-slate-600">{props.label}</p>
        <p data-testid={props.testId} className={`truncate text-2xl font-bold tabular-nums tracking-tight ${props.valueClass ?? "text-slate-900"}`}>
          {props.value}
        </p>
      </div>
    </Card>
  );
}

export function DashboardPage() {
  const [month, setMonth] = useState(currentMonth);
  const summaryFetcher = useCallback(() => api.getSummary(month), [month]);
  const trendFetcher = useCallback(() => api.getTrend(month, 6), [month]);
  const categoriesFetcher = useCallback(() => api.listCategories(), []);
  const summary = useQuery(summaryFetcher);
  const trend = useQuery(trendFetcher);
  const categories = useQuery(categoriesFetcher);

  const categoryById = useMemo(() => new Map((categories.data ?? []).map((c) => [c.id, c])), [categories.data]);

  const s = summary.data;
  const isEmpty = s !== null && s.incomeCents === 0 && s.expenseCents === 0 && s.byCategory.length === 0 && s.budgets.length === 0;
  const trendHasData = (trend.data ?? []).some((p) => p.incomeCents > 0 || p.expenseCents > 0);
  const error = summary.error ?? trend.error;
  const reloadAll = () => {
    summary.reload();
    trend.reload();
    categories.reload();
  };

  return (
    <div>
      <PageHeader title="Dashboard" subtitle={`Your finances for ${monthLabel(month)}`} actions={<MonthPicker value={month} onChange={setMonth} />} />

      {error && !s && <ErrorBanner message={error} onRetry={reloadAll} />}
      {!s && !error && <LoadingState label="Loading dashboard…" />}

      {s && (
        <div className={`space-y-6 transition-opacity ${summary.loading ? "opacity-60" : ""}`} aria-busy={summary.loading}>
          {error && <ErrorBanner message={error} onRetry={reloadAll} />}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <StatCard
              label="Income"
              testId="summary-income"
              value={formatCents(s.incomeCents)}
              icon={<ArrowDownIcon />}
              tone="bg-emerald-100 text-emerald-800"
              valueClass="text-emerald-800"
            />
            <StatCard
              label="Expenses"
              testId="summary-expense"
              value={formatCents(s.expenseCents)}
              icon={<ArrowUpIcon />}
              tone="bg-rose-100 text-rose-800"
              valueClass="text-rose-800"
            />
            <StatCard
              label="Net"
              testId="summary-net"
              value={formatCents(s.netCents)}
              icon={<ScaleIcon />}
              tone="bg-indigo-100 text-indigo-800"
              valueClass={s.netCents < 0 ? "text-rose-800" : "text-slate-900"}
            />
          </div>

          {isEmpty ? (
            <EmptyState
              title={`No activity in ${monthLabel(month)}`}
              description="Record income and expenses to see where your money goes. Pick another month to look at earlier activity."
            >
              <Link
                to="/transactions"
                className="inline-flex min-h-10 items-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                Record a transaction
              </Link>
            </EmptyState>
          ) : (
            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <h2 className="mb-4 text-base font-semibold text-slate-900">Spending by category</h2>
                {s.byCategory.length > 0 ? (
                  <SpendingDonut data={s.byCategory} totalCents={s.expenseCents} />
                ) : (
                  <p className="py-10 text-center text-sm text-slate-600">No spending recorded in {monthLabel(month)}.</p>
                )}
              </Card>
              <Card>
                <h2 className="mb-4 text-base font-semibold text-slate-900">Budget progress</h2>
                {s.budgets.length > 0 ? (
                  <ul className="space-y-5">
                    {s.budgets.map((b) => {
                      const cat = categoryById.get(b.categoryId);
                      const over = b.percentUsed > 100;
                      return (
                        <li key={b.budgetId} data-testid="dashboard-budget">
                          <div className="mb-2 flex items-center justify-between gap-3 text-sm">
                            <span className="flex min-w-0 items-center gap-2 font-medium text-slate-900">
                              <CategoryDot color={cat?.color ?? "#64748b"} />
                              <span className="truncate">{cat?.name ?? `Category ${b.categoryId}`}</span>
                              {over && <OverBudgetBadge />}
                            </span>
                            <span className={`shrink-0 tabular-nums ${over ? "font-semibold text-rose-700" : "text-slate-600"}`}>
                              {formatCents(b.spentCents)} of {formatCents(b.limitCents)}
                            </span>
                          </div>
                          <ProgressBar percent={b.percentUsed} label={`${cat?.name ?? "Category"} budget`} />
                          <p className={`mt-1 text-xs ${over ? "font-medium text-rose-700" : "text-slate-600"}`}>
                            {b.percentUsed}% used
                          </p>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="py-10 text-center text-sm text-slate-600">
                    No budgets set for {monthLabel(month)}. <Link className="font-medium text-indigo-700 underline" to="/budgets">Set up a budget</Link>
                  </p>
                )}
              </Card>
            </div>
          )}

          {(trendHasData || !isEmpty) && (
            <Card>
              <h2 className="mb-1 text-base font-semibold text-slate-900">Income vs expenses</h2>
              <p className="mb-4 text-sm text-slate-600">Six months ending {monthLabel(month)}</p>
              {trend.data ? <TrendChart data={trend.data} /> : <LoadingState label="Loading trend…" />}
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
