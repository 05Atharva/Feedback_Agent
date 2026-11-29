import { useCallback, useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, errorMessage } from '../api/client';
import { BudgetBar, OverBudgetBadge, budgetStatus } from '../components/BudgetBar';
import { MonthSelect } from '../components/MonthSelect';
import { ArrowDownIcon, ArrowUpIcon, ReceiptIcon, ScaleIcon } from '../components/icons';
import { ColorDot, EmptyState, ErrorState, LoadingBlock, PageHeader, Skeleton, buttonClass, cardClass } from '../components/ui';
import { useDocumentTitle, useQuery } from '../hooks/hooks';
import { currentMonth, monthLabel } from '../lib/date';
import { formatCents, formatCompactCents } from '../lib/money';

function StatCard({
  label,
  value,
  testId,
  tone,
  icon,
}: {
  label: string;
  value: string;
  testId: string;
  tone: 'income' | 'expense' | 'net-positive' | 'net-negative';
  icon: ReactNode;
}) {
  const iconTone = {
    income: 'bg-emerald-50 text-emerald-700',
    expense: 'bg-rose-50 text-rose-700',
    'net-positive': 'bg-indigo-50 text-indigo-700',
    'net-negative': 'bg-red-50 text-red-700',
  }[tone];
  const valueTone = tone === 'net-negative' ? 'text-red-700' : 'text-slate-900';
  return (
    <div className={`${cardClass} flex items-center gap-4 p-5`}>
      <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${iconTone}`}>{icon}</div>
      <div className="min-w-0">
        <p className="text-sm font-medium text-slate-600">{label}</p>
        <p data-testid={testId} className={`truncate text-2xl font-semibold tabular-nums tracking-tight ${valueTone}`}>
          {value}
        </p>
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <LoadingBlock label="Loading dashboard">
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-24 rounded-xl" />
        ))}
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-72 rounded-xl" />
        <Skeleton className="h-72 rounded-xl" />
      </div>
      <Skeleton className="mt-6 h-72 rounded-xl" />
    </LoadingBlock>
  );
}

export default function Dashboard() {
  useDocumentTitle('Dashboard');
  const [month, setMonth] = useState(currentMonth);

  const fetcher = useCallback(async () => {
    const [summary, trend, categories] = await Promise.all([
      api.summary(month),
      api.trend(month, 6),
      api.listCategories(),
    ]);
    return { summary, trend, categories };
  }, [month]);
  const { data, error, loading, reload } = useQuery(fetcher);

  const names = new Map((data?.categories ?? []).map((c) => [c.id, c]));
  const summary = data?.summary;
  const monthEmpty =
    !!summary &&
    summary.incomeCents === 0 &&
    summary.expenseCents === 0 &&
    summary.byCategory.length === 0 &&
    summary.budgets.length === 0;
  const trendHasData = !!data?.trend.some((t) => t.incomeCents > 0 || t.expenseCents > 0);
  const totalSpent = summary?.byCategory.reduce((sum, c) => sum + c.totalCents, 0) ?? 0;

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description={`Your finances for ${monthLabel(month)}`}
        actions={<MonthSelect value={month} onChange={setMonth} />}
      />

      {loading && <DashboardSkeleton />}
      {!loading && error !== undefined && <ErrorState message={errorMessage(error)} onRetry={reload} />}

      {summary && data && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard label="Income" testId="summary-income" tone="income" icon={<ArrowUpIcon />} value={formatCents(summary.incomeCents)} />
            <StatCard label="Expenses" testId="summary-expense" tone="expense" icon={<ArrowDownIcon />} value={formatCents(summary.expenseCents)} />
            <StatCard
              label="Net"
              testId="summary-net"
              tone={summary.netCents < 0 ? 'net-negative' : 'net-positive'}
              icon={<ScaleIcon />}
              value={formatCents(summary.netCents)}
            />
          </div>

          {monthEmpty ? (
            <div className={cardClass}>
              <EmptyState
                icon={<ReceiptIcon className="h-6 w-6" />}
                title={`No activity in ${monthLabel(month)}`}
                description="Record an income or expense to see your spending breakdown, budgets and trends here."
                action={
                  <Link to="/transactions" className={buttonClass('primary')}>
                    Go to transactions
                  </Link>
                }
              />
            </div>
          ) : (
            <div className="grid gap-6 lg:grid-cols-2">
              <section className={`${cardClass} p-5`}>
                <h2 className="text-base font-semibold text-slate-900">
                  Spending by category
                </h2>
                {summary.byCategory.length === 0 ? (
                  <p className="py-10 text-center text-sm text-slate-600">No spending recorded this month.</p>
                ) : (
                  <div className="mt-4 flex flex-col items-center gap-6 sm:flex-row">
                    <div className="relative h-48 w-48 shrink-0" role="img" aria-label={`Donut chart of ${formatCents(totalSpent)} spending across ${summary.byCategory.length} categories`}>
                      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                        <PieChart>
                          <Pie
                            data={summary.byCategory}
                            dataKey="totalCents"
                            nameKey="name"
                            innerRadius={58}
                            outerRadius={90}
                            paddingAngle={2}
                            stroke="#fff"
                            isAnimationActive={false}
                          >
                            {summary.byCategory.map((c) => (
                              <Cell key={c.categoryId} fill={c.color} />
                            ))}
                          </Pie>
                        </PieChart>
                      </ResponsiveContainer>
                      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                        <span className="text-xs text-slate-600">Total</span>
                        <span className="text-base font-semibold tabular-nums">{formatCents(totalSpent)}</span>
                      </div>
                    </div>
                    <ul className="w-full min-w-0 flex-1 space-y-2.5" aria-label="Spending breakdown">
                      {summary.byCategory.map((c) => (
                        <li key={c.categoryId} className="flex items-center gap-2.5 text-sm">
                          <ColorDot color={c.color} className="h-3 w-3" />
                          <span className="min-w-0 flex-1 truncate text-slate-800">{c.name}</span>
                          <span className="tabular-nums text-slate-600">
                            {totalSpent > 0 ? Math.round((c.totalCents / totalSpent) * 100) : 0}%
                          </span>
                          <span className="w-24 text-right font-medium tabular-nums">{formatCents(c.totalCents)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>

              <section aria-labelledby="budget-progress" className={`${cardClass} p-5`}>
                <div className="flex items-center justify-between">
                  <h2 id="budget-progress" className="text-base font-semibold text-slate-900">
                    Budget progress
                  </h2>
                  <Link to="/budgets" className="text-sm font-medium text-indigo-700 hover:underline">
                    Manage
                  </Link>
                </div>
                {summary.budgets.length === 0 ? (
                  <p className="py-10 text-center text-sm text-slate-600">
                    No budgets set for {monthLabel(month)}.
                  </p>
                ) : (
                  <ul className="mt-4 space-y-5">
                    {summary.budgets.map((b) => {
                      const cat = names.get(b.categoryId);
                      const over = budgetStatus(b.percentUsed) === 'over';
                      return (
                        <li key={b.budgetId} data-over={over || undefined}>
                          <div className="mb-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                            <ColorDot color={cat?.color ?? '#94a3b8'} />
                            <span className="min-w-[8rem] flex-1 break-words font-medium text-slate-800">
                              {cat?.name ?? 'Category'}
                            </span>
                            {over && <OverBudgetBadge />}
                            <span className={`tabular-nums ${over ? 'font-semibold text-red-700' : 'text-slate-600'}`}>
                              {formatCents(b.spentCents)} of {formatCents(b.limitCents)}
                            </span>
                          </div>
                          <BudgetBar percent={b.percentUsed} label={`${cat?.name ?? 'Category'} budget`} />
                          <p className={`mt-1 text-xs tabular-nums ${over ? 'font-medium text-red-700' : 'text-slate-600'}`}>
                            {over
                              ? `${formatCents(b.spentCents - b.limitCents)} over (${b.percentUsed}%)`
                              : `${b.percentUsed}% used`}
                          </p>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>
          )}

          {(trendHasData || !monthEmpty) && (
            <section aria-labelledby="trend" className={`${cardClass} p-5`}>
              <h2 id="trend" className="text-base font-semibold text-slate-900">
                Income vs expenses, last 6 months
              </h2>
              <div
                className="mt-4 h-72"
                role="img"
                aria-label={`Bar chart of monthly income and expenses ending ${monthLabel(month)}`}
              >
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart
                    data={data.trend.map((t) => ({
                      label: monthLabel(t.month, 'short'),
                      full: monthLabel(t.month),
                      Income: t.incomeCents,
                      Expenses: t.expenseCents,
                    }))}
                    margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: '#475569', fontSize: 12 }} />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      width={56}
                      tick={{ fill: '#475569', fontSize: 12 }}
                      tickFormatter={(v: number) => formatCompactCents(v)}
                    />
                    <Tooltip
                      cursor={{ fill: '#f1f5f9' }}
                      formatter={(v) => formatCents(Number(v))}
                      labelFormatter={(_, payload) => (payload?.[0]?.payload as { full?: string } | undefined)?.full ?? ''}
                    />
                    <Legend iconType="circle" />
                    <Bar dataKey="Income" fill="#059669" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                    <Bar dataKey="Expenses" fill="#e11d48" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
