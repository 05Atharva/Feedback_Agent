import { useCallback, useState } from "react";
import { api, errorMessage } from "../api/client";
import type { BudgetWithProgress } from "../api/types";
import { BudgetFormModal } from "../components/BudgetFormModal";
import { Button, IconButton } from "../components/Button";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { EmptyState } from "../components/EmptyState";
import { Card, CategoryDot, ErrorBanner, LoadingState, PageHeader } from "../components/Feedback";
import { PencilIcon, PlusIcon, TrashIcon } from "../components/Icons";
import { MonthPicker } from "../components/MonthPicker";
import { OverBudgetBadge, ProgressBar } from "../components/ProgressBar";
import { useQuery } from "../hooks/useQuery";
import { useToast } from "../hooks/useToast";
import { currentMonth, monthLabel } from "../lib/dates";
import { formatCents } from "../lib/money";

export function BudgetsPage() {
  const toast = useToast();
  const [month, setMonth] = useState(currentMonth);
  const budgetsFetcher = useCallback(() => api.listBudgets(month), [month]);
  const categoriesFetcher = useCallback(() => api.listCategories("expense"), []);
  const budgets = useQuery(budgetsFetcher);
  const categories = useQuery(categoriesFetcher);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<BudgetWithProgress | null>(null);
  const [deleting, setDeleting] = useState<BudgetWithProgress | null>(null);
  const [busy, setBusy] = useState(false);

  const confirmDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await api.deleteBudget(deleting.id);
      toast.success("Budget deleted.");
      budgets.reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
      setDeleting(null);
    }
  };

  const list = budgets.data;

  return (
    <div>
      <PageHeader
        title="Budgets"
        subtitle={`Monthly spending limits for ${monthLabel(month)}`}
        actions={
          <>
            <MonthPicker value={month} onChange={setMonth} />
            <Button onClick={() => setCreating(true)} icon={<PlusIcon width={16} height={16} />}>
              Add budget
            </Button>
          </>
        }
      />

      {budgets.error && <ErrorBanner message={budgets.error} onRetry={budgets.reload} />}
      {!list && !budgets.error && <LoadingState label="Loading budgets…" />}

      {list && list.length === 0 && (
        <EmptyState
          title={`No budgets for ${monthLabel(month)}`}
          description="Set a monthly limit for an expense category to track how much you have left to spend."
        />
      )}

      {list && list.length > 0 && (
        <ul className={`grid gap-4 transition-opacity md:grid-cols-2 ${budgets.loading ? "opacity-60" : ""}`} aria-busy={budgets.loading}>
          {list.map((b) => {
            const over = b.spentCents > b.limitCents;
            return (
              <li key={b.id} data-testid="budget-row">
                <Card className="h-full">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <CategoryDot color={b.categoryColor} className="h-3.5 w-3.5" />
                      <h2 className="truncate text-base font-semibold text-slate-900">{b.categoryName}</h2>
                      {over && <OverBudgetBadge />}
                    </div>
                    <div className="flex shrink-0 -mr-2 -mt-1">
                      <IconButton label="Edit" onClick={() => setEditing(b)}>
                        <PencilIcon width={18} height={18} />
                      </IconButton>
                      <IconButton label="Delete" tone="danger" onClick={() => setDeleting(b)}>
                        <TrashIcon width={18} height={18} />
                      </IconButton>
                    </div>
                  </div>
                  <div className="mt-4">
                    <ProgressBar percent={b.percentUsed} label={`${b.categoryName} budget used`} />
                    <p className={`mt-1.5 text-xs font-medium ${over ? "text-rose-700" : "text-slate-600"}`}>{b.percentUsed}% used</p>
                  </div>
                  <dl className="mt-4 grid grid-cols-3 gap-2 text-sm">
                    <div>
                      <dt className="text-xs text-slate-600">Limit</dt>
                      <dd className="font-semibold tabular-nums text-slate-900">{formatCents(b.limitCents)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-600">Spent</dt>
                      <dd className="font-semibold tabular-nums text-slate-900">{formatCents(b.spentCents)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-600">{over ? "Over by" : "Remaining"}</dt>
                      <dd className={`font-semibold tabular-nums ${over ? "text-rose-700" : "text-emerald-800"}`}>
                        {formatCents(over ? -b.remainingCents : b.remainingCents)}
                      </dd>
                    </div>
                  </dl>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      {(creating || editing) && (
        <BudgetFormModal
          month={month}
          categories={categories.data ?? []}
          budget={editing}
          onClose={() => {
            setCreating(false);
            setEditing(null);
          }}
          onSaved={() => {
            setCreating(false);
            setEditing(null);
            budgets.reload();
          }}
        />
      )}

      {deleting && (
        <ConfirmDialog
          title="Delete budget?"
          message={`The ${monthLabel(month)} budget for "${deleting.categoryName}" will be removed. Your transactions are not affected.`}
          busy={busy}
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  );
}
