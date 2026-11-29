import { lazy, Suspense, useState, type ReactNode } from 'react';
import { api } from '../api';
import { OverBudgetBadge, ProgressBar, isOverBudget } from '../components/BudgetProgress';
import { MonthSelect } from '../components/MonthSelect';
import { Money } from '../components/Money';
import { Card, CategoryDot, EmptyState, ErrorAlert, LoadingBlock, PageHeader } from '../components/ui';
import { useCategories } from '../hooks/useCategories';
import { useQuery } from '../hooks/useQuery';
import { currentMonth, longMonth } from '../lib/dates';
import { formatCents } from '../lib/money';

const CategoryDonut = lazy(() => import('../components/Charts').then((m) => ({ default: m.CategoryDonut })));
const TrendChart = lazy(() => import('../components/Charts').then((m) => ({ default: m.TrendChart })));

function SummaryCard({ label, children, accent }: { label: string; children: ReactNode; accent: string }) {
  return (
    <Card className="p-4 sm:p-5">
      <div className="flex items-center gap-2">
        <span className={`h-2 w-2 rounded-full ${accent}`} aria-hidden="true" />
        <h2 className="text-sm font-medium text-slate-600">{label}</h2>
      </div>
      <p className="mt-2 text-2xl sm:text-3xl font-semibold tracking-tight">{children}</p>
    </Card>
  );
}

export function Dashboard() {
  const [month, setMonth] = useState(currentMonth());
  const summary = useQuery((s) => api.summary.get(month, s), [month]);
  const trend = useQuery((s) => api.summary.trend(month, 6, s), [month]);
  const categories = useCategories();

  const data = summary.data;
  const error = summary.error ?? trend.error;
  const loading = (summary.loading && !data) || (trend.loading && !trend.data);
  const trendHasData = (trend.data ?? []).some((p) => p.incomeCents > 0 || p.expenseCents > 0);
  const monthEmpty = data ? data.incomeCents === 0 && data.expenseCents === 0 && data.byCategory.length === 0 && data.budgets.length === 0 : false;
  const nameOf = (id: number) => categories.data?.find((c) => c.id === id);

  return (
    <>
      <PageHeader title="Dashboard" description={`Your finances for ${longMonth(month)}`} actions={<MonthSelect value={month} onChange={setMonth} />} />

      {error && (
        <div className="mb-6">
          <ErrorAlert
            message={error.message}
            onRetry={() => {
              summary.reload();
              trend.reload();
            }}
          />
        </div>
      )}

      {loading && !error && <LoadingBlock label="Loading dashboard" />}

      {data && trend.data && (
        <div className={summary.loading ? 'opacity-60 transition-opacity' : 'transition-opacity'} aria-busy={summary.loading}>
          <div className="grid gap-4 sm:grid-cols-3">
            <SummaryCard label="Total income" accent="bg-emerald-600">
              <Money cents={data.incomeCents} tone="income" data-testid="summary-income" />
            </SummaryCard>
            <SummaryCard label="Total expenses" accent="bg-rose-600">
              <Money cents={data.expenseCents} tone="expense" data-testid="summary-expense" />
            </SummaryCard>
            <SummaryCard label="Net" accent="bg-indigo-600">
              <Money cents={data.netCents} tone="net" data-testid="summary-net" />
            </SummaryCard>
          </div>

          {monthEmpty && !trendHasData ? (
            <Card className="mt-6">
              <EmptyState
                title="No data yet"
                message={`There are no transactions or budgets for ${longMonth(month)}. Add a transaction to start tracking your spending.`}
              />
            </Card>
          ) : (
            <div className="mt-6 grid gap-6 lg:grid-cols-2">
              {monthEmpty ? (
                <Card className="lg:col-span-2">
                  <EmptyState
                    title={`Nothing recorded for ${longMonth(month)}`}
                    message="Pick another month or add a transaction to see spending by category and budget progress."
                  />
                </Card>
              ) : (
                <>
                  <Card className="p-5">
                    <h2 className="mb-4 text-base font-semibold text-slate-900">Spending by category</h2>
                    {data.byCategory.length > 0 ? (
                      <Suspense fallback={<LoadingBlock label="Loading chart" />}>
                        <CategoryDonut data={data.byCategory} />
                      </Suspense>
                    ) : (
                      <p className="py-8 text-center text-sm text-slate-600">No expenses recorded this month.</p>
                    )}
                  </Card>
                  <Card className="p-5">
                    <h2 className="mb-4 text-base font-semibold text-slate-900">Budget progress</h2>
                    {data.budgets.length > 0 ? (
                      <ul className="space-y-5">
                        {data.budgets.map((b) => {
                          const cat = nameOf(b.categoryId);
                          const over = isOverBudget(b.spentCents, b.limitCents);
                          const name = cat?.name ?? `Category ${b.categoryId}`;
                          return (
                            <li key={b.budgetId} data-over={over ? 'true' : 'false'}>
                              <div className="mb-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                                {cat && <CategoryDot color={cat.color} />}
                                <span className="font-medium text-slate-900">{name}</span>
                                {over && <OverBudgetBadge />}
                                <span className={`ml-auto tabular-nums ${over ? 'font-semibold text-rose-700' : 'text-slate-600'}`}>
                                  {formatCents(b.spentCents)} of {formatCents(b.limitCents)}
                                </span>
                              </div>
                              <ProgressBar spentCents={b.spentCents} limitCents={b.limitCents} percentUsed={b.percentUsed} label={name} />
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <p className="py-8 text-center text-sm text-slate-600">No budgets set for this month.</p>
                    )}
                  </Card>
                </>
              )}
              {trendHasData && (
                <Card className="p-5 lg:col-span-2">
                  <h2 className="mb-4 text-base font-semibold text-slate-900">Income vs expenses, last 6 months</h2>
                  <Suspense fallback={<LoadingBlock label="Loading chart" />}>
                    <TrendChart data={trend.data ?? []} />
                  </Suspense>
                </Card>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
}
