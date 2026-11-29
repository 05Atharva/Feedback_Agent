import { useCallback, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, errorMessage } from '../api/client';
import type { BudgetWithProgress, Summary, TrendPoint } from '../api/types';
import { Card, PageHeader } from '../components/PageHeader';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { LoadingBlock } from '../components/Spinner';
import { MonthSelect } from '../components/MonthSelect';
import { ProgressBar } from '../components/ProgressBar';
import { useAsyncData } from '../hooks/useAsyncData';
import { currentMonth, formatMonth } from '../lib/dates';
import { formatCents } from '../lib/money';

const INCOME_COLOR = '#059669';
const EXPENSE_COLOR = '#e11d48';

function SummaryCard({ label, testId, value, tone }: { label: string; testId: string; value: number; tone: 'income' | 'expense' | 'net' }) {
  const color =
    tone === 'income' ? 'text-emerald-700' : tone === 'expense' ? 'text-rose-700' : value < 0 ? 'text-rose-700' : 'text-slate-900';
  const bar = tone === 'income' ? 'bg-emerald-500' : tone === 'expense' ? 'bg-rose-500' : 'bg-accent-500';
  return (
    <Card as="div" className="relative overflow-hidden p-5">
      <span className={`absolute inset-y-0 left-0 w-1 ${bar}`} aria-hidden="true" />
      <p className="text-sm font-medium text-slate-600">{label}</p>
      <p data-testid={testId} className={`mt-2 text-2xl font-semibold tracking-tight sm:text-3xl ${color}`}>
        {formatCents(value)}
      </p>
    </Card>
  );
}

export default function DashboardPage() {
  const [month, setMonth] = useState(currentMonth);
  const fetchAll = useCallback(() => Promise.all([api.summary(month), api.trend(month, 6), api.budgets(month)]), [month]);
  const { data, error, loading, reload } = useAsyncData(fetchAll);

  return (
    <div>
      <PageHeader title="Dashboard" subtitle={`Your finances for ${formatMonth(month, { withYear: true, long: true })}`} actions={<MonthSelect value={month} onChange={setMonth} />} />

      {loading && <LoadingBlock label="Loading dashboard..." />}
      {!loading && error && (
        <Card>
          <ErrorState message={errorMessage(error)} onRetry={reload} />
        </Card>
      )}
      {!loading && !error && data && <DashboardBody month={month} data={data} />}
    </div>
  );
}

type DashboardData = [Summary, TrendPoint[], BudgetWithProgress[]];

function DashboardBody({ month, data }: { month: string; data: DashboardData }) {
  const [summary, trend, budgets] = data;
  const trendHasData = trend.some((t) => t.incomeCents > 0 || t.expenseCents > 0);
  const hasData =
    summary.incomeCents > 0 || summary.expenseCents > 0 || summary.byCategory.length > 0 || budgets.length > 0 || trendHasData;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <SummaryCard label="Total income" testId="summary-income" value={summary.incomeCents} tone="income" />
        <SummaryCard label="Total expenses" testId="summary-expense" value={summary.expenseCents} tone="expense" />
        <SummaryCard label="Net" testId="summary-net" value={summary.netCents} tone="net" />
      </div>

      {!hasData ? (
        <Card>
          <EmptyState
            title="No activity yet"
            description="Record your first transaction to see spending by category, budget progress and your six-month trend."
          />
        </Card>
      ) : (
        <>
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="p-5 sm:p-6">
              <h2 className="text-base font-semibold text-slate-900">Spending by category</h2>
              <SpendingChart byCategory={summary.byCategory} total={summary.expenseCents} />
            </Card>
            <Card className="p-5 sm:p-6">
              <h2 className="text-base font-semibold text-slate-900">Budget progress</h2>
              {budgets.length === 0 ? (
                <p className="mt-4 text-sm text-slate-600">
                  No budgets set for {formatMonth(month, { withYear: true, long: true })}. Add one from the budgets page to track your limits here.
                </p>
              ) : (
                <ul className="mt-4 space-y-5">
                  {budgets.map((b) => {
                    const over = b.spentCents > b.limitCents;
                    return (
                      <li key={b.id}>
                        <div className="mb-2 flex items-center justify-between gap-3 text-sm">
                          <span className="flex min-w-0 items-center gap-2 font-medium text-slate-900">
                            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: b.categoryColor }} aria-hidden="true" />
                            <span className="truncate">{b.categoryName}</span>
                          </span>
                          <span className={over ? 'font-medium text-rose-700' : 'text-slate-600'}>
                            {formatCents(b.spentCents)} of {formatCents(b.limitCents)}
                          </span>
                        </div>
                        <ProgressBar percent={b.percentUsed} over={over} color={b.categoryColor} label={`${b.categoryName} budget`} />
                        {over && (
                          <p className="mt-1.5 text-xs font-medium text-rose-700">Over budget by {formatCents(b.spentCents - b.limitCents)}</p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </div>

          <Card className="p-5 sm:p-6">
            <h2 className="text-base font-semibold text-slate-900">Income vs expenses</h2>
            <p className="mt-0.5 text-sm text-slate-600">Last 6 months ending {formatMonth(month, { withYear: true })}</p>
            <TrendChart trend={trend} />
          </Card>
        </>
      )}
    </div>
  );
}

function SpendingChart({ byCategory, total }: { byCategory: { categoryId: number; name: string; color: string; totalCents: number }[]; total: number }) {
  if (byCategory.length === 0) {
    return <p className="mt-4 text-sm text-slate-600">No expenses recorded this month.</p>;
  }
  const summaryText = byCategory.map((c) => `${c.name} ${formatCents(c.totalCents)}`).join(', ');
  return (
    <div className="mt-4 flex flex-col items-center gap-6 sm:flex-row">
      <div role="img" aria-label={`Spending by category: ${summaryText}`} className="relative h-48 w-48 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={byCategory} dataKey="totalCents" nameKey="name" innerRadius={58} outerRadius={88} paddingAngle={2} stroke="none" isAnimationActive={false}>
              {byCategory.map((c) => (
                <Cell key={c.categoryId} fill={c.color} />
              ))}
            </Pie>
            <Tooltip formatter={(v: number) => formatCents(v)} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xs text-slate-600">Total</span>
          <span className="text-base font-semibold text-slate-900">{formatCents(total)}</span>
        </div>
      </div>
      <ul className="w-full min-w-0 flex-1 space-y-2.5" aria-label="Legend">
        {byCategory.map((c) => (
          <li key={c.categoryId} className="flex items-center justify-between gap-3 text-sm">
            <span className="flex min-w-0 items-center gap-2 text-slate-800">
              <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: c.color }} aria-hidden="true" />
              <span className="truncate">{c.name}</span>
            </span>
            <span className="shrink-0 tabular-nums text-slate-600">
              {formatCents(c.totalCents)}
              <span className="ml-2 text-xs text-slate-500">{total > 0 ? Math.round((c.totalCents / total) * 100) : 0}%</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function TrendChart({ trend }: { trend: { month: string; incomeCents: number; expenseCents: number }[] }) {
  const rows = trend.map((t) => ({ label: formatMonth(t.month), Income: t.incomeCents, Expenses: t.expenseCents }));
  const summaryText = trend
    .map((t) => `${formatMonth(t.month, { withYear: true })}: income ${formatCents(t.incomeCents)}, expenses ${formatCents(t.expenseCents)}`)
    .join('; ');
  return (
    <div role="img" aria-label={`Income versus expenses. ${summaryText}`} className="mt-4 h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={4}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: '#475569', fontSize: 12 }} />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={56}
            tick={{ fill: '#475569', fontSize: 12 }}
            tickFormatter={(v: number) => `$${Math.round(v / 100).toLocaleString('en-US')}`}
          />
          <Tooltip formatter={(v: number) => formatCents(v)} cursor={{ fill: '#f1f5f9' }} />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 13 }} />
          <Bar isAnimationActive={false} dataKey="Income" fill={INCOME_COLOR} radius={[4, 4, 0, 0]} maxBarSize={28} />
          <Bar isAnimationActive={false} dataKey="Expenses" fill={EXPENSE_COLOR} radius={[4, 4, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
