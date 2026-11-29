import { useState } from 'react';
import { api, errorMessage } from '../api/client';
import { BudgetForm } from '../components/BudgetForm';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PageHeader } from '../components/Layout';
import { Modal } from '../components/Modal';
import { MonthPicker } from '../components/MonthPicker';
import { OverBudgetNote, ProgressBar, budgetTone } from '../components/ProgressBar';
import { EmptyState, ErrorState, LoadingState } from '../components/states';
import { useToast } from '../components/Toast';
import { PencilIcon, PlusIcon, TrashIcon } from '../components/icons';
import { useAsyncData } from '../hooks/useAsyncData';
import { currentMonth, formatCents, monthLabel } from '../lib/format';
import type { BudgetWithProgress } from '../types';
import { CategoryDot } from './TransactionsPage';

export default function BudgetsPage() {
  const toast = useToast();
  const [month, setMonth] = useState(currentMonth());
  const [editing, setEditing] = useState<BudgetWithProgress | 'new' | null>(null);
  const [deleting, setDeleting] = useState<BudgetWithProgress | null>(null);
  const [busy, setBusy] = useState(false);

  const budgets = useAsyncData(() => api.budgets.list(month), [month]);
  const categories = useAsyncData(() => api.categories.list('expense'), []);

  const list = budgets.data ?? [];
  const used = new Set(list.map((b) => b.categoryId));
  const available = (categories.data ?? []).filter((c) => !used.has(c.id));

  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    try {
      await api.budgets.remove(deleting.id);
      toast.success('Budget deleted');
      setDeleting(null);
      budgets.reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Budgets"
        subtitle="Set a monthly limit for each expense category."
        actions={
          <>
            <MonthPicker value={month} onChange={setMonth} />
            <button type="button" className="btn-primary" onClick={() => setEditing('new')}>
              <PlusIcon width={18} height={18} />
              Add budget
            </button>
          </>
        }
      />

      {budgets.error ? (
        <ErrorState message={budgets.error} onRetry={budgets.reload} />
      ) : budgets.loading && !budgets.data ? (
        <LoadingState label="Loading budgets…" />
      ) : list.length === 0 ? (
        <div className="card">
          <EmptyState title={`No budgets for ${monthLabel(month)}`}>Add a budget to track how much you spend in a category this month.</EmptyState>
        </div>
      ) : (
        <ul className={`grid gap-4 md:grid-cols-2 ${budgets.loading ? 'opacity-60' : ''}`} aria-busy={budgets.loading}>
          {list.map((b) => {
            const tone = budgetTone(b.percentUsed);
            const over = tone === 'over';
            return (
              <li
                key={b.id}
                data-testid="budget-row"
                className={`card p-4 ${over ? 'border-rose-300 bg-rose-50' : ''}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <CategoryDot color={b.categoryColor} />
                    <h2 className="truncate font-semibold text-slate-900">{b.categoryName}</h2>
                  </div>
                  <div className="-mr-2 -mt-1 flex gap-1">
                    <button type="button" className="icon-btn" aria-label="Edit" title="Edit" onClick={() => setEditing(b)}>
                      <PencilIcon />
                    </button>
                    <button type="button" className="icon-btn hover:text-rose-700" aria-label="Delete" title="Delete" onClick={() => setDeleting(b)}>
                      <TrashIcon />
                    </button>
                  </div>
                </div>
                <div className="mt-3">
                  <ProgressBar percent={b.percentUsed} label={`${b.categoryName} budget used`} />
                  <div className="mt-2 flex items-center justify-between text-sm">
                    <span className={`font-semibold ${over ? 'text-rose-700' : tone === 'warn' ? 'text-amber-800' : 'text-slate-700'}`}>
                      {b.percentUsed}% used
                    </span>
                    {over && <OverBudgetNote overByCents={-b.remainingCents} />}
                  </div>
                </div>
                <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-200 pt-3 text-sm">
                  <div>
                    <dt className="text-xs text-slate-600">Limit</dt>
                    <dd className="font-semibold tabular-nums">{formatCents(b.limitCents)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-600">Spent</dt>
                    <dd className="font-semibold tabular-nums">{formatCents(b.spentCents)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-600">Remaining</dt>
                    <dd className={`font-semibold tabular-nums ${over ? 'text-rose-700' : ''}`}>{formatCents(b.remainingCents)}</dd>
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
            month={month}
            categories={available}
            hasExpenseCategories={(categories.data ?? []).length > 0}
            initial={editing === 'new' ? undefined : editing}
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
          title="Delete budget?"
          message={`The ${deleting.categoryName} budget for ${monthLabel(deleting.month)} will be removed. Your transactions are not affected.`}
          busy={busy}
          onCancel={() => setDeleting(null)}
          onConfirm={confirmDelete}
        />
      )}
    </div>
  );
}
