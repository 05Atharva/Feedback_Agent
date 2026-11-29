import { useState } from 'react';
import { api } from '../api/client';
import type { BudgetWithProgress } from '../api/types';
import { BudgetForm } from '../components/BudgetForm';
import { Button, IconButton } from '../components/Button';
import { Card, PageHeader } from '../components/Card';
import { CategoryDot } from '../components/CategoryDot';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState, ErrorState } from '../components/EmptyState';
import { PencilIcon, PlusIcon, TrashIcon } from '../components/icons';
import { Modal } from '../components/Modal';
import { MonthPicker } from '../components/MonthPicker';
import { ProgressBar } from '../components/ProgressBar';
import { PageLoading } from '../components/Spinner';
import { useToast } from '../components/Toast';
import { useAsyncData } from '../hooks/useAsyncData';
import { useCategories } from '../hooks/useCategories';
import { currentMonth, monthLabel } from '../lib/dates';
import { formatCents } from '../lib/money';
import { errorMessage } from '../lib/serverErrors';

export function BudgetsPage() {
  const toast = useToast();
  const [month, setMonth] = useState(currentMonth());
  const budgets = useAsyncData(() => api.listBudgets(month), `budgets-${month}`);
  const categories = useCategories();
  const [editing, setEditing] = useState<BudgetWithProgress | 'new' | null>(null);
  const [deleting, setDeleting] = useState<BudgetWithProgress | null>(null);
  const [busy, setBusy] = useState(false);

  const list = budgets.data ?? [];

  const confirmDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await api.deleteBudget(deleting.id);
      toast.success(`Budget for "${deleting.categoryName}" deleted`);
      setDeleting(null);
      budgets.reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="Budgets" subtitle={`Monthly limits for ${monthLabel(month)}`}>
        <MonthPicker value={month} onChange={setMonth} />
        <Button onClick={() => setEditing('new')} disabled={categories.loading && !categories.data}>
          <PlusIcon width={16} height={16} />
          Add budget
        </Button>
      </PageHeader>

      {budgets.error && !budgets.data ? (
        <Card>
          <ErrorState message={budgets.error.message} onRetry={budgets.reload} />
        </Card>
      ) : budgets.loading && !budgets.data ? (
        <PageLoading label="Loading budgets" />
      ) : list.length === 0 ? (
        <Card>
          <EmptyState
            title="No budgets for this month"
            message="Use the Add budget button above to set a spending limit for an expense category."
          />
        </Card>
      ) : (
        <ul className={`grid gap-4 md:grid-cols-2 ${budgets.loading ? 'opacity-60' : ''}`} aria-busy={budgets.loading}>
          {list.map((b) => {
            const over = b.remainingCents < 0;
            return (
              <li
                key={b.id}
                data-testid="budget-row"
                className={`rounded-2xl border bg-white p-5 shadow-sm ${over ? 'border-red-300' : 'border-slate-200'}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <CategoryDot color={b.categoryColor} size={12} />
                    <h2 className="truncate text-base font-semibold text-slate-900">{b.categoryName}</h2>
                    {over && (
                      <span className="shrink-0 rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700">
                        Over budget
                      </span>
                    )}
                  </div>
                  <div className="-mr-2 -mt-1 flex shrink-0">
                    <IconButton label="Edit" onClick={() => setEditing(b)}>
                      <PencilIcon />
                    </IconButton>
                    <IconButton label="Delete" tone="danger" onClick={() => setDeleting(b)}>
                      <TrashIcon />
                    </IconButton>
                  </div>
                </div>
                <div className="mt-4">
                  <ProgressBar percent={b.percentUsed} label={`${b.categoryName} budget used`} />
                  <p className={`mt-1.5 text-xs font-medium ${over ? 'text-red-700' : 'text-slate-600'}`}>{b.percentUsed}% used</p>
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
                    <dt className="text-xs text-slate-600">{over ? 'Over by' : 'Remaining'}</dt>
                    <dd className={`font-semibold tabular-nums ${over ? 'text-red-700' : 'text-emerald-700'}`}>
                      {formatCents(Math.abs(b.remainingCents))}
                    </dd>
                  </div>
                </dl>
              </li>
            );
          })}
        </ul>
      )}

      {editing && (
        <Modal title={editing === 'new' ? 'Add budget' : 'Edit budget'} onClose={() => setEditing(null)} size="sm">
          <BudgetForm
            categories={categories.data ?? []}
            month={month}
            budget={editing === 'new' ? undefined : editing}
            onCancel={() => setEditing(null)}
            onSaved={() => {
              setEditing(null);
              budgets.reload();
            }}
          />
        </Modal>
      )}
      {deleting && (
        <ConfirmDialog
          title="Delete budget"
          message={`Delete the ${monthLabel(deleting.month)} budget for "${deleting.categoryName}"?`}
          busy={busy}
          onCancel={() => setDeleting(null)}
          onConfirm={confirmDelete}
        />
      )}
    </>
  );
}
