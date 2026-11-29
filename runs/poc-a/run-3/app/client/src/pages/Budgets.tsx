import { useState, type ReactNode } from 'react';
import { api, type BudgetWithProgress } from '../api';
import { BudgetForm } from '../components/BudgetForm';
import { OverBudgetBadge, ProgressBar, isOverBudget } from '../components/BudgetProgress';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EditIcon, PlusIcon, TrashIcon } from '../components/icons';
import { Modal } from '../components/Modal';
import { MonthSelect } from '../components/MonthSelect';
import { Money } from '../components/Money';
import { useToast } from '../components/Toast';
import { Button, Card, CategoryDot, EmptyState, ErrorAlert, IconButton, LoadingBlock, PageHeader } from '../components/ui';
import { useCategories } from '../hooks/useCategories';
import { errorMessage, useQuery } from '../hooks/useQuery';
import { currentMonth, longMonth } from '../lib/dates';

type Dialog = { kind: 'form'; budget?: BudgetWithProgress } | { kind: 'delete'; budget: BudgetWithProgress } | null;

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-600">{label}</dt>
      <dd className="mt-0.5 text-sm font-semibold text-slate-900">{children}</dd>
    </div>
  );
}

export function Budgets() {
  const toast = useToast();
  const [month, setMonth] = useState(currentMonth());
  const [dialog, setDialog] = useState<Dialog>(null);
  const [deleting, setDeleting] = useState(false);
  const list = useQuery((signal) => api.budgets.list(month, signal), [month]);
  const categories = useCategories();

  async function confirmDelete() {
    if (dialog?.kind !== 'delete') return;
    setDeleting(true);
    try {
      await api.budgets.remove(dialog.budget.id);
      toast.success('Budget deleted');
      list.reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setDeleting(false);
      setDialog(null);
    }
  }

  const items = list.data ?? [];

  return (
    <>
      <PageHeader
        title="Budgets"
        description={`Monthly spending limits for ${longMonth(month)}`}
        actions={
          <>
            <MonthSelect value={month} onChange={setMonth} />
            <Button variant="primary" onClick={() => setDialog({ kind: 'form' })}>
              <PlusIcon className="h-4 w-4" />
              Add budget
            </Button>
          </>
        }
      />

      {list.error && (
        <div className="mb-4">
          <ErrorAlert message={list.error.message} onRetry={list.reload} />
        </div>
      )}

      {list.loading && !list.data ? (
        <LoadingBlock label="Loading budgets" />
      ) : list.data && items.length === 0 ? (
        <Card>
          <EmptyState title="No budgets for this month" message="Set a monthly limit for an expense category to track how much you have left to spend." />
        </Card>
      ) : list.data ? (
        <ul className={`grid gap-4 lg:grid-cols-2 ${list.loading ? 'opacity-60' : ''}`} aria-busy={list.loading}>
          {items.map((b) => {
            const over = isOverBudget(b.spentCents, b.limitCents);
            return (
              <li
                key={b.id}
                data-testid="budget-row"
                data-over={over ? 'true' : 'false'}
                className={`rounded-xl border bg-white p-5 shadow-card ${over ? 'border-rose-300 ring-1 ring-rose-200' : 'border-slate-200'}`}
              >
                <div className="flex items-center gap-3">
                  <CategoryDot color={b.categoryColor} className="h-3.5 w-3.5" />
                  <h2 className="min-w-0 flex-1 truncate text-base font-semibold text-slate-900">{b.categoryName}</h2>
                  {over && <OverBudgetBadge />}
                  <div className="-mr-2 flex gap-1">
                    <IconButton label="Edit" onClick={() => setDialog({ kind: 'form', budget: b })}>
                      <EditIcon className="h-4 w-4" />
                    </IconButton>
                    <IconButton label="Delete" danger onClick={() => setDialog({ kind: 'delete', budget: b })}>
                      <TrashIcon className="h-4 w-4" />
                    </IconButton>
                  </div>
                </div>
                <div className="mt-4">
                  <ProgressBar spentCents={b.spentCents} limitCents={b.limitCents} percentUsed={b.percentUsed} label={b.categoryName} />
                  <p className={`mt-1.5 text-xs font-medium ${over ? 'text-rose-700' : 'text-slate-600'}`}>{b.percentUsed}% used</p>
                </div>
                <dl className="mt-3 grid grid-cols-3 gap-3">
                  <Stat label="Limit">
                    <Money cents={b.limitCents} />
                  </Stat>
                  <Stat label="Spent">
                    <Money cents={b.spentCents} tone={over ? 'expense' : 'plain'} />
                  </Stat>
                  <Stat label={over ? 'Over by' : 'Remaining'}>
                    <Money cents={over ? -b.remainingCents : b.remainingCents} tone={over ? 'expense' : 'income'} />
                  </Stat>
                </dl>
              </li>
            );
          })}
        </ul>
      ) : null}

      {dialog?.kind === 'form' && (
        <Modal title={dialog.budget ? 'Edit budget' : 'New budget'} onClose={() => setDialog(null)} size="sm">
          <BudgetForm
            month={month}
            categories={categories.data ?? []}
            budget={dialog.budget}
            onCancel={() => setDialog(null)}
            onSaved={() => {
              setDialog(null);
              list.reload();
            }}
          />
        </Modal>
      )}
      {dialog?.kind === 'delete' && (
        <ConfirmDialog
          title="Delete budget"
          message={`Delete the ${longMonth(month)} budget for "${dialog.budget.categoryName}"?`}
          busy={deleting}
          onConfirm={confirmDelete}
          onCancel={() => setDialog(null)}
        />
      )}
    </>
  );
}
