import { useCallback, useMemo, useState } from 'react';
import { api, errorMessage } from '../api/client';
import type { BudgetWithProgress } from '../api/types';
import { BudgetForm } from '../components/BudgetForm';
import { Button, IconButton } from '../components/Button';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { PencilIcon, PlusIcon, TrashIcon } from '../components/icons';
import { Modal } from '../components/Modal';
import { MonthSelect } from '../components/MonthSelect';
import { Card, PageHeader } from '../components/PageHeader';
import { ProgressBar } from '../components/ProgressBar';
import { LoadingBlock } from '../components/Spinner';
import { useToast } from '../components/Toast';
import { useAsyncData } from '../hooks/useAsyncData';
import { currentMonth, formatMonth } from '../lib/dates';
import { formatCents } from '../lib/money';

export default function BudgetsPage() {
  const toast = useToast();
  const [month, setMonth] = useState(currentMonth);
  const [editing, setEditing] = useState<BudgetWithProgress | 'new' | null>(null);
  const [deleting, setDeleting] = useState<BudgetWithProgress | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const fetchBudgets = useCallback(() => api.budgets(month), [month]);
  const budgets = useAsyncData(fetchBudgets);
  const fetchExpenseCategories = useCallback(() => api.categories('expense'), []);
  const categories = useAsyncData(fetchExpenseCategories);

  const available = useMemo(() => {
    const used = new Set((budgets.data ?? []).map((b) => b.categoryId));
    return (categories.data ?? []).filter((c) => !used.has(c.id));
  }, [budgets.data, categories.data]);

  const save = async (input: { categoryId: number; limitCents: number }) => {
    if (editing && editing !== 'new') {
      await api.updateBudget(editing.id, { limitCents: input.limitCents });
      toast.success('Budget updated');
    } else {
      await api.createBudget({ categoryId: input.categoryId, month, limitCents: input.limitCents });
      toast.success('Budget added');
    }
    setEditing(null);
    budgets.reload();
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await api.deleteBudget(deleting.id);
      toast.success('Budget deleted');
      budgets.reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setDeleteBusy(false);
      setDeleting(null);
    }
  };

  const monthLabel = formatMonth(month, { withYear: true, long: true });
  const list = budgets.data;

  return (
    <div>
      <PageHeader
        title="Budgets"
        subtitle={`Monthly spending limits for ${monthLabel}`}
        actions={
          <>
            <MonthSelect value={month} onChange={setMonth} />
            <Button variant="primary" onClick={() => setEditing('new')} icon={<PlusIcon width={18} height={18} />}>
              Add budget
            </Button>
          </>
        }
      />

      {budgets.loading && <LoadingBlock label="Loading budgets..." />}
      {budgets.error && !budgets.loading && (
        <Card>
          <ErrorState message={errorMessage(budgets.error)} onRetry={budgets.reload} />
        </Card>
      )}
      {!budgets.loading && !budgets.error && list && list.length === 0 && (
        <Card>
          <EmptyState
            title={`No budgets for ${monthLabel}`}
            description="Set a monthly limit for an expense category to track how much you have left to spend."
          />
        </Card>
      )}
      {!budgets.loading && !budgets.error && list && list.length > 0 && (
        <ul className="space-y-4">
          {list.map((b) => {
            const over = b.spentCents > b.limitCents;
            return (
              <li key={b.id} data-testid="budget-row">
                <Card as="div" className={`p-5 ${over ? 'border-rose-300' : ''}`}>
                  <div className="flex items-center gap-3">
                    <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: b.categoryColor }} aria-hidden="true" />
                    <h2 className="min-w-0 flex-1 truncate text-base font-semibold text-slate-900">{b.categoryName}</h2>
                    {over && (
                      <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-800">Over budget</span>
                    )}
                    <IconButton aria-label="Edit" onClick={() => setEditing(b)}>
                      <PencilIcon width={18} height={18} />
                    </IconButton>
                    <IconButton aria-label="Delete" tone="danger" onClick={() => setDeleting(b)}>
                      <TrashIcon width={18} height={18} />
                    </IconButton>
                  </div>
                  <div className="mt-4">
                    <ProgressBar percent={b.percentUsed} over={over} color={b.categoryColor} label={`${b.categoryName} budget used`} />
                  </div>
                  <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
                    <div>
                      <dt className="text-xs text-slate-600">Limit</dt>
                      <dd className="mt-0.5 font-semibold text-slate-900">{formatCents(b.limitCents)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-600">Spent</dt>
                      <dd className="mt-0.5 font-semibold text-slate-900">{formatCents(b.spentCents)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-600">Remaining</dt>
                      <dd className={`mt-0.5 font-semibold ${over ? 'text-rose-700' : 'text-emerald-700'}`}>{formatCents(b.remainingCents)}</dd>
                    </div>
                  </dl>
                  <p className="mt-2 text-xs text-slate-600">{b.percentUsed}% used</p>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      {editing && (
        <Modal title={editing === 'new' ? 'New budget' : 'Edit budget'} onClose={() => setEditing(null)}>
          <BudgetForm
            categories={available}
            initial={editing === 'new' ? undefined : editing}
            onSubmit={save}
            onCancel={() => setEditing(null)}
          />
        </Modal>
      )}
      {deleting && (
        <ConfirmDialog
          title="Are you sure?"
          message={`This will permanently remove the ${deleting.categoryName} budget for ${monthLabel}.`}
          busy={deleteBusy}
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  );
}
