import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { SummaryCategory, TrendPoint } from "../api/types";
import { formatCents, formatCompactCents } from "../lib/money";
import { monthLabel } from "../lib/dates";
import { CategoryDot } from "./Feedback";

export const INCOME_COLOR = "#059669";
export const EXPENSE_COLOR = "#e11d48";

export function SpendingDonut({ data, totalCents }: { data: SummaryCategory[]; totalCents: number }) {
  const total = data.reduce((s, c) => s + c.totalCents, 0) || 1;
  const summary = data.map((c) => `${c.name} ${formatCents(c.totalCents)}`).join(", ");
  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row">
      <div
        className="relative h-52 w-52 shrink-0"
        role="img"
        aria-label={`Spending by category: ${summary}`}
        data-testid="spending-chart"
      >
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <PieChart>
            <Pie
              data={data}
              dataKey="totalCents"
              nameKey="name"
              innerRadius={62}
              outerRadius={96}
              paddingAngle={data.length > 1 ? 2 : 0}
              stroke="none"
              isAnimationActive={false}
            >
              {data.map((c) => (
                <Cell key={c.categoryId} fill={c.color} />
              ))}
            </Pie>
            <Tooltip formatter={(v) => formatCents(Number(v))} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xs font-medium text-slate-600">Total spent</span>
          <span className="text-lg font-bold text-slate-900">{formatCents(totalCents)}</span>
        </div>
      </div>
      <ul className="w-full min-w-0 flex-1 space-y-2.5" aria-label="Spending legend">
        {data.map((c) => (
          <li key={c.categoryId} className="flex items-center gap-3 text-sm">
            <CategoryDot color={c.color} />
            <span className="min-w-0 flex-1 truncate font-medium text-slate-800">{c.name}</span>
            <span className="text-slate-600">{Math.round((c.totalCents / total) * 100)}%</span>
            <span className="w-24 text-right font-semibold tabular-nums text-slate-900">{formatCents(c.totalCents)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function TrendChart({ data }: { data: TrendPoint[] }) {
  const rows = data.map((p) => ({ ...p, label: monthLabel(p.month, "short"), full: monthLabel(p.month) }));
  const summary = data
    .map((p) => `${monthLabel(p.month)}: income ${formatCents(p.incomeCents)}, expenses ${formatCents(p.expenseCents)}`)
    .join("; ");
  return (
    <div className="h-72 w-full" role="img" aria-label={`Income versus expenses, last ${data.length} months. ${summary}`} data-testid="trend-chart">
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <BarChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={4}>
          <CartesianGrid vertical={false} stroke="#e2e8f0" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "#475569", fontSize: 12 }} />
          <YAxis
            width={56}
            tickLine={false}
            axisLine={false}
            tick={{ fill: "#475569", fontSize: 12 }}
            tickFormatter={(v) => formatCompactCents(Number(v))}
          />
          <Tooltip
            formatter={(v) => formatCents(Number(v))}
            labelFormatter={(_, payload) => String(payload?.[0]?.payload?.full ?? "")}
            cursor={{ fill: "#f1f5f9" }}
          />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 13 }} formatter={(v) => <span style={{ color: "#334155" }}>{v}</span>} />
          <Bar dataKey="incomeCents" name="Income" fill={INCOME_COLOR} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
          <Bar dataKey="expenseCents" name="Expenses" fill={EXPENSE_COLOR} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
