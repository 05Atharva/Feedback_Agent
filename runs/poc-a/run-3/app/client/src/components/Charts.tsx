import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { SummaryCategory, TrendPoint } from '../api/types';
import { shortMonth } from '../lib/dates';
import { formatCents } from '../lib/money';

export function CategoryDonut({ data }: { data: SummaryCategory[] }) {
  const total = data.reduce((s, d) => s + d.totalCents, 0);
  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row">
      <div
        className="h-56 w-56 shrink-0"
        role="img"
        aria-label={`Spending by category, total ${formatCents(total)}`}
        data-testid="category-chart"
      >
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie isAnimationActive={false} data={data} dataKey="totalCents" nameKey="name" innerRadius={62} outerRadius={104} paddingAngle={2} stroke="none">
              {data.map((d) => (
                <Cell key={d.categoryId} fill={d.color} />
              ))}
            </Pie>
            <Tooltip formatter={(v) => formatCents(Number(v))} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="w-full min-w-0 flex-1 space-y-2.5" aria-label="Spending by category legend">
        {data.map((d) => (
          <li key={d.categoryId} className="flex items-start gap-3 text-sm">
            <span className="mt-1 h-3 w-3 shrink-0 rounded-full ring-1 ring-black/10" style={{ backgroundColor: d.color }} aria-hidden="true" />
            <span className="min-w-0 flex-1 break-words text-slate-800">
              {d.name}
              <span className="ml-2 text-xs tabular-nums text-slate-600">{total > 0 ? `${Math.round((d.totalCents / total) * 100)}%` : ''}</span>
            </span>
            <span className="shrink-0 text-right font-medium tabular-nums text-slate-900">{formatCents(d.totalCents)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function TrendChart({ data }: { data: TrendPoint[] }) {
  const rows = data.map((d) => ({ ...d, label: shortMonth(d.month) }));
  const summary = data.map((d) => `${d.month}: income ${formatCents(d.incomeCents)}, expenses ${formatCents(d.expenseCents)}`).join('; ');
  return (
    <div className="h-72 w-full" role="img" aria-label={`Income versus expenses, last ${data.length} months. ${summary}`} data-testid="trend-chart">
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
          <Tooltip formatter={(v) => formatCents(Number(v))} cursor={{ fill: '#f1f5f9' }} />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 13 }} />
          <Bar isAnimationActive={false} dataKey="incomeCents" name="Income" fill="#059669" radius={[4, 4, 0, 0]} maxBarSize={28} />
          <Bar isAnimationActive={false} dataKey="expenseCents" name="Expenses" fill="#e11d48" radius={[4, 4, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
