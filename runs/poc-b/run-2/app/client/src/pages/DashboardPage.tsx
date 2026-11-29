import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../api/client';
import { PageHeader } from '../components/Layout';
import { MonthPicker } from '../components/MonthPicker';
import { OverBudgetNote, ProgressBar, budgetTone } from '../components/ProgressBar';
import { EmptyState, ErrorState, LoadingState } from '../components/states';
import { useAsyncData } from '../hooks/useAsyncData';
import { currentMonth, formatCents, monthLabel } from '../lib/format';
import type { TrendPoint } from '../types';
import { CategoryDot } from './TransactionsPage';

const INCOME_COLOR = '#059669';
const EXPENSE_COLOR = '#e11d48';

function SummaryCard({ label, testId, value, tone }: { label: string; testId: string; value: number; tone: 'income' | 'expense' | 'net' }) {
  const color =
    tone === 'income' ? 'text-emerald-700' : tone === 'expense' ? 'text-rose-700' : value < 0 ? 'text-rose-700' : 'text-slate-900';
  const accent = tone === 'income' ? 'bg-emerald-500' : tone === 'expense' ? 'bg-rose-500' : 'bg-brand-500';
  return (
    <div className="card relative overflow-hidden p-5">
      <span className={`absolute inset-y-0 left-0 w-1 ${accent}`} aria-hidden="true" />
      <p className="text-sm font-medium text-slate-600">{label}</p>
      <p data-testid={testId} className={`mt-1 text-2xl font-bold tabular-nums tracking-tight sm:text-3xl ${color}`}>
        {formatCents(value)}
      </p>
    </div>
  );
}

function Panel({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={`card p-5 ${className}`}>
      <h2 className="mb-4 text-base font-semibold text-slate-900">{title}</h2>
      {children}
    </section>
  );
}

function trendHasData(points: TrendPoint[] | undefined): boolean {
  return (points ?? []).some((p) => p.incomeCents > 0 || p.expenseCents > 0);
}

export default function DashboardPage() {
  const [month, setMonth] = useState(currentMonth());
  const summary = useAsyncData(() => api.summary.get(month), [month]);
  const budgets = useAsyncData(() => api.budgets.list(month), [month]);
  const trend = useAsyncData(() => api.summary.trend(month, 6), [month]);

  const s = summary.data;
  const hasMonthData = Boolean(s && (s.incomeCents > 0 || s.expenseCents > 0 || s.byCategory.length > 0));
  const budgetList = budgets.data ?? [];
  const nothingAtAll = Boolean(s) && !hasMonthData && budgetList.length === 0 && !trendHasData(trend.data) && !trend.loading;

  const failed = summary.error ?? budgets.error ?? trend.error;
  const retry = () => {
    summary.reload();
    budgets.reload();
    trend.reload();
  };

  const totalSpend = s?.byCategory.reduce((sum, c) => sum + c.totalCents, 0) ?? 0;
  const trendData = (trend.data ?? []).map((p) => ({
    label: monthLabel(p.month, true),
    Income: p.incomeCents / 100,
    Expenses: p.expenseCents / 100,
  }));

  return (
    <div>
      <PageHeader title="Dashboard" subtitle={monthLabel(month)} actions={<MonthPicker value={month} onChange={setMonth} />} />

      {failed ? (
        <ErrorState message={failed} onRetry={retry} />
      ) : !s ? (
        <LoadingState label="Loading dashboard…" />
      ) : (
        <div className={`space-y-6 ${summary.loading ? 'opacity-70' : ''}`} aria-busy={summary.loading}>
          <div className="grid gap-4 sm:grid-cols-3">
            <SummaryCard label="Total income" testId="summary-income" value={s.incomeCents} tone="income" />
            <SummaryCard label="Total expenses" testId="summary-expense" value={s.expenseCents} tone="expense" />
            <SummaryCard label="Net" testId="summary-net" value={s.netCents} tone="net" />
          </div>

          {nothingAtAll ? (
            <div className="card">
              <EmptyState title="No data yet">
                Nothing has been recorded for this period.{' '}
                <Link to="/transactions" className="font-semibold text-brand-700 underline">
                  Record your first transaction
                </Link>{' '}
                to see spending charts, budgets and trends.
              </EmptyState>
            </div>
          ) : (
            <>
              <div className="grid gap-6 lg:grid-cols-2">
                <Panel title="Spending by category">
                  {s.byCategory.length === 0 ? (
                    <p className="py-10 text-center text-sm text-slate-600">No spending recorded in {monthLabel(month)}.</p>
                  ) : (
                    <div className="flex flex-col items-center gap-4 sm:flex-row">
                      <div
                        className="h-52 w-52 shrink-0"
                        role="img"
                        aria-label={`Spending breakdown, total ${formatCents(totalSpend)}`}
                      >
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={s.byCategory}
                              dataKey="totalCents"
                              nameKey="name"
                              innerRadius={58}
                              outerRadius={92}
                              paddingAngle={2}
                              stroke="#fff"
                              isAnimationActive={false}
                            >
                              {s.byCategory.map((c) => (
                                <Cell key={c.categoryId} fill={c.color} />
                              ))}
                            </Pie>
                            <Tooltip formatter={(v: number) => formatCents(v)} />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                      <ul className="w-full min-w-0 flex-1 space-y-2" aria-label="Spending legend">
                        {s.byCategory.map((c) => (
                          <li key={c.categoryId} className="flex items-center justify-between gap-3 text-sm">
                            <span className="flex min-w-0 items-center gap-2">
                              <CategoryDot color={c.color} />
                              <span className="truncate text-slate-800">{c.name}</span>
                            </span>
                            <span className="shrink-0 tabular-nums text-slate-700">
                              <span className="font-semibold">{formatCents(c.totalCents)}</span>
                              <span className="ml-2 text-xs text-slate-600">{Math.round((c.totalCents / totalSpend) * 100)}%</span>
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </Panel>

                <Panel title="Budget progress">
                  {budgets.loading && !budgets.data ? (
                    <LoadingState label="Loading budgets…" />
                  ) : budgetList.length === 0 ? (
                    <p className="py-10 text-center text-sm text-slate-600">
                      No budgets for {monthLabel(month)}.{' '}
                      <Link to="/budgets" className="font-semibold text-brand-700 underline">
                        Set one up
                      </Link>
                    </p>
                  ) : (
                    <ul className="space-y-4">
                      {budgetList.map((b) => {
                        const tone = budgetTone(b.percentUsed);
                        const over = tone === 'over';
                        return (
                          <li key={b.id} className={over ? 'rounded-lg border border-rose-300 bg-rose-50 p-3' : 'p-0.5'}>
                            <div className="mb-1.5 flex items-center justify-between gap-2 text-sm">
                              <span className="flex min-w-0 items-center gap-2 font-medium text-slate-900">
                                <CategoryDot color={b.categoryColor} />
                                <span className="truncate">{b.categoryName}</span>
                              </span>
                              <span className="shrink-0 tabular-nums text-slate-700">
                                {formatCents(b.spentCents)} <span className="text-slate-600">/ {formatCents(b.limitCents)}</span>
                              </span>
                            </div>
                            <ProgressBar percent={b.percentUsed} label={`${b.categoryName} budget used`} />
                            <div className="mt-1 flex items-center justify-between text-xs">
                              <span className={`font-semibold ${over ? 'text-rose-700' : tone === 'warn' ? 'text-amber-800' : 'text-slate-600'}`}>
                                {b.percentUsed}% used
                              </span>
                              {over && <OverBudgetNote overByCents={-b.remainingCents} />}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </Panel>
              </div>

              <Panel title="Income vs expenses, last 6 months">
                {trend.loading && !trend.data ? (
                  <LoadingState label="Loading trend…" />
                ) : (
                  <div
                    className="h-72 w-full"
                    role="img"
                    aria-label={`Income and expenses for the 6 months ending ${monthLabel(month)}`}
                  >
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={trendData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis dataKey="label" tick={{ fill: '#475569', fontSize: 12 }} axisLine={false} tickLine={false} />
                        <YAxis
                          tick={{ fill: '#475569', fontSize: 12 }}
                          axisLine={false}
                          tickLine={false}
                          width={56}
                          tickFormatter={(v: number) => `$${v >= 1000 ? `${Math.round(v / 100) / 10}k` : v}`}
                        />
                        <Tooltip formatter={(v: number) => formatCents(Math.round(v * 100))} cursor={{ fill: '#f1f5f9' }} />
                        <Legend iconType="circle" />
                        <Bar dataKey="Income" fill={INCOME_COLOR} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                        <Bar dataKey="Expenses" fill={EXPENSE_COLOR} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </Panel>
            </>
          )}
        </div>
      )}
    </div>
  );
}
