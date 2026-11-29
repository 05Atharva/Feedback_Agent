import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../api/client';
import { Button } from '../components/Button';
import { Card, CardHeader, PageHeader } from '../components/Card';
import { CategoryDot } from '../components/CategoryDot';
import { EmptyState, ErrorState } from '../components/EmptyState';
import { MonthPicker } from '../components/MonthPicker';
import { ProgressBar } from '../components/ProgressBar';
import { PageLoading } from '../components/Spinner';
import { useAsyncData } from '../hooks/useAsyncData';
import { currentMonth, monthLabel, shortMonthLabel } from '../lib/dates';
import { formatCents } from '../lib/money';

const INCOME_COLOR = '#059669';
const EXPENSE_COLOR = '#dc2626';

function SummaryCard({ label, value, testId, tone }: { label: string; value: number; testId: string; tone: string }) {
  return (
    <Card className="p-5">
      <p className="text-sm font-medium text-slate-600">{label}</p>
      <p data-testid={testId} className={`mt-2 text-2xl font-bold tabular-nums sm:text-3xl ${tone}`}>
        {formatCents(value)}
      </p>
    </Card>
  );
}

const compact = (cents: number) => {
  const d = cents / 100;
  return Math.abs(d) >= 1000 ? `$${Math.round(d / 100) / 10}k` : `$${Math.round(d)}`;
};

export function DashboardPage() {
  const [month, setMonth] = useState(currentMonth());
  const summary = useAsyncData(() => api.summary(month), `summary-${month}`);
  const trend = useAsyncData(() => api.trend(month, 6), `trend-${month}`);
  const budgets = useAsyncData(() => api.listBudgets(month), `budgets-${month}`);

  const s = summary.data;
  const trendData = (trend.data ?? []).map((p) => ({
    label: shortMonthLabel(p.month),
    Income: p.incomeCents,
    Expenses: p.expenseCents,
  }));
  const hasData =
    !!s &&
    (s.incomeCents > 0 ||
      s.expenseCents > 0 ||
      s.budgets.length > 0 ||
      (trend.data ?? []).some((p) => p.incomeCents > 0 || p.expenseCents > 0));
  const loading = summary.loading && !s;

  return (
    <>
      <PageHeader title="Dashboard" subtitle={`Overview for ${monthLabel(month)}`}>
        <MonthPicker value={month} onChange={setMonth} />
      </PageHeader>

      {summary.error && !s ? (
        <Card>
          <ErrorState message={summary.error.message} onRetry={summary.reload} />
        </Card>
      ) : loading ? (
        <PageLoading label="Loading dashboard" />
      ) : s ? (
        <div className="space-y-6" aria-busy={summary.loading}>
          <div className="grid gap-4 sm:grid-cols-3">
            <SummaryCard label="Total income" value={s.incomeCents} testId="summary-income" tone="text-emerald-700" />
            <SummaryCard label="Total expenses" value={s.expenseCents} testId="summary-expense" tone="text-red-700" />
            <SummaryCard
              label="Net"
              value={s.netCents}
              testId="summary-net"
              tone={s.netCents < 0 ? 'text-red-700' : 'text-slate-900'}
            />
          </div>

          {!hasData ? (
            <Card>
              <EmptyState
                title="Nothing to show yet"
                message="Add your first transaction to see spending by category, budget progress and your six-month trend."
                action={
                  <Link
                    to="/transactions"
                    className="inline-flex rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700"
                  >
                    Record a transaction
                  </Link>
                }
              />
            </Card>
          ) : (
            <>
              <div className="grid gap-6 lg:grid-cols-2">
                <Card>
                  <CardHeader title="Spending by category" />
                  <div className="p-5">
                    {s.byCategory.length === 0 ? (
                      <p className="py-10 text-center text-sm text-slate-600">No expenses recorded this month.</p>
                    ) : (
                      <div className="flex flex-col items-center gap-6 sm:flex-row">
                        <div
                          role="img"
                          aria-label={`Spending by category: ${s.byCategory.map((c) => `${c.name} ${formatCents(c.totalCents)}`).join(', ')}`}
                          className="h-52 w-52 shrink-0"
                        >
                          <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                              <Pie
                                data={s.byCategory}
                                dataKey="totalCents"
                                nameKey="name"
                                innerRadius="62%"
                                outerRadius="100%"
                                paddingAngle={2}
                                stroke="none"
                                isAnimationActive={false}
                              >
                                {s.byCategory.map((c) => (
                                  <Cell key={c.categoryId} fill={c.color} />
                                ))}
                              </Pie>
                              <Tooltip formatter={(v) => formatCents(Number(v))} />
                            </PieChart>
                          </ResponsiveContainer>
                        </div>
                        <ul className="w-full min-w-0 flex-1 space-y-2.5" aria-label="Category legend">
                          {s.byCategory.map((c) => (
                            <li key={c.categoryId} className="flex items-center gap-2.5 text-sm">
                              <CategoryDot color={c.color} size={12} />
                              <span className="min-w-0 flex-1 truncate text-slate-800">{c.name}</span>
                              <span className="font-medium tabular-nums text-slate-900">{formatCents(c.totalCents)}</span>
                              <span className="w-12 text-right text-xs tabular-nums text-slate-600">
                                {s.expenseCents > 0 ? Math.round((c.totalCents / s.expenseCents) * 100) : 0}%
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </Card>

                <Card>
                  <CardHeader title="Budget progress">
                    <Link to="/budgets" className="text-sm font-medium text-indigo-700 hover:underline">
                      Manage
                    </Link>
                  </CardHeader>
                  <div className="p-5">
                    {budgets.loading && !budgets.data ? (
                      <PageLoading label="Loading budgets" />
                    ) : (budgets.data ?? []).length === 0 ? (
                      <p className="py-10 text-center text-sm text-slate-600">
                        No budgets for this month.{' '}
                        <Link to="/budgets" className="font-medium text-indigo-700 hover:underline">
                          Set one up
                        </Link>
                      </p>
                    ) : (
                      <ul className="space-y-5">
                        {(budgets.data ?? []).map((b) => {
                          const over = b.spentCents > b.limitCents;
                          return (
                            <li key={b.id}>
                              <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                                <span className="flex min-w-0 items-center gap-2 font-medium text-slate-900">
                                  <CategoryDot color={b.categoryColor} />
                                  <span className="truncate">{b.categoryName}</span>
                                </span>
                                <span className={`shrink-0 tabular-nums ${over ? 'font-semibold text-red-700' : 'text-slate-600'}`}>
                                  {formatCents(b.spentCents)} of {formatCents(b.limitCents)}
                                </span>
                              </div>
                              <ProgressBar percent={b.percentUsed} label={`${b.categoryName} budget`} />
                              {over && (
                                <p className="mt-1.5 text-xs font-semibold text-red-700">
                                  Over budget by {formatCents(b.spentCents - b.limitCents)}
                                </p>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </Card>
              </div>

              <Card>
                <CardHeader title="Income vs expenses, last 6 months" />
                <div className="p-5">
                  <div
                    role="img"
                    aria-label={`Income and expenses by month: ${(trend.data ?? [])
                      .map((p) => `${shortMonthLabel(p.month)} income ${formatCents(p.incomeCents)}, expenses ${formatCents(p.expenseCents)}`)
                      .join('; ')}`}
                    className="h-72 w-full"
                  >
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={trendData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={4}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                        <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: '#475569', fontSize: 12 }} />
                        <YAxis
                          tickFormatter={compact}
                          tickLine={false}
                          axisLine={false}
                          width={48}
                          tick={{ fill: '#475569', fontSize: 12 }}
                        />
                        <Tooltip formatter={(v) => formatCents(Number(v))} cursor={{ fill: '#f1f5f9' }} />
                        <Legend iconType="circle" />
                        <Bar isAnimationActive={false} dataKey="Income" fill={INCOME_COLOR} radius={[4, 4, 0, 0]} />
                        <Bar isAnimationActive={false} dataKey="Expenses" fill={EXPENSE_COLOR} radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  {trend.error && <p className="mt-2 text-sm text-red-700">{trend.error.message}</p>}
                </div>
              </Card>
            </>
          )}
        </div>
      ) : null}
      {summary.error && s && (
        <p role="alert" className="mt-4 text-sm text-red-700">
          {summary.error.message} <Button variant="ghost" onClick={summary.reload}>Retry</Button>
        </p>
      )}
    </>
  );
}
