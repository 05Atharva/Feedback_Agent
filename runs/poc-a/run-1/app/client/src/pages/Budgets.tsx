import { useCallback, useState } from 'react';
import { api, errorMessage } from '../api/client';
import { BudgetBar, OverBudgetBadge, budgetStatus } from '../components/BudgetBar';
import { BudgetForm } from '../components/BudgetForm';
import { ConfirmDialog, Modal } from '../components/Modal';
import { MonthSelect } from '../components/MonthSelect';
import { useToast } from '../components/Toast';
import { PencilIcon, PlusIcon, TargetIcon, TrashIcon } from '../components/icons';
import {
  Button,
  ColorDot,
  EmptyState,
  ErrorState,
  IconButton,
  LoadingBlock,
  PageHeader,
  Skeleton,
  cardClass,
} from '../components/ui';
import { useDocumentTitle, useQuery } from '../hooks/hooks';
import { currentMonth, monthLabel } from '../lib/date';
import { formatCents } from '../lib/money';
import type { BudgetWithProgress } from '../types';

export default function Budgets() {
  useDocumentTitle('Budgets');
  const toast = useToast();
  const [month, setMonth] = useState(currentMonth);

  const fetcher = useCallback(async () => {
    const [budgets, categories] = await Promise.all([api.listBudgets(month), api.listCategories('expense')]);
    return { budgets, categories };
  }, [month]);
  const { data, error, loading, reload } = useQuery(fetcher);

  const [editing, setEditing] = useState<BudgetWithProgress | 'new' | null>(null);
  const [deleting, setDeleting] = useState<BudgetWithProgress | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  async function confirmDelete() {
    if (!deleting) return;
    setDeletingBusy(true);
    try {
      await api.deleteBudget(deleting.id);
      toast.success(`Budget for ${deleting.categoryName} deleted`);
      setDeleting(null);
      reload();
    } catch (err) {
      toast.error(errorMessage(err));
      setDeleting(null);
    } finally {
      setDeletingBusy(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Budgets"
        description={`Monthly spending limits for ${monthLabel(month)}`}
        actions={
          <>
            <MonthSelect value={month} onChange={setMonth} />
            <Button variant="primary" icon={<PlusIcon />} onClick={() => setEditing('new')} disabled={loading || !data}>
              Add budget
            </Button>
          </>
        }
      />

      {loading && (
        <LoadingBlock label="Loading budgets">
          <div className="grid gap-4 md:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-36 rounded-xl" />
            ))}
          </div>
        </LoadingBlock>
      )}
      {!loading && error !== undefined && <ErrorState message={errorMessage(error)} onRetry={reload} />}

      {!loading && data &&
        (data.budgets.length === 0 ? (
          <div className={cardClass}>
            <EmptyState
              icon={<TargetIcon className="h-6 w-6" />}
              title={`No budgets for ${monthLabel(month)}`}
              description="Use Add budget to set a monthly limit for an expense category and track how much you've spent."
            />
          </div>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2">
            {data.budgets.map((b) => {
              const status = budgetStatus(b.percentUsed);
              const over = status === 'over' || b.remainingCents < 0;
              return (
                <li
                  key={b.id}
                  data-testid="budget-row"
                  data-over={over || undefined}
                  className={`${cardClass} p-5 ${over ? 'border-red-300 ring-1 ring-red-200' : ''}`}
                >
                  <div className="flex items-center gap-3">
                    <ColorDot color={b.categoryColor} className="h-4 w-4" />
                    <h2 className="min-w-0 flex-1 truncate text-base font-semibold text-slate-900">{b.categoryName}</h2>
                    {over && <OverBudgetBadge />}
                    <div className="flex items-center">
                      <IconButton label="Edit" onClick={() => setEditing(b)}>
                        <PencilIcon />
                      </IconButton>
                      <IconButton label="Delete" tone="danger" onClick={() => setDeleting(b)}>
                        <TrashIcon />
                      </IconButton>
                    </div>
                  </div>
                  <div className="mt-4">
                    <BudgetBar percent={b.percentUsed} label={`${b.categoryName} budget used`} />
                    <p className={`mt-1.5 text-xs tabular-nums ${over ? 'font-medium text-red-700' : 'text-slate-600'}`}>
                      {b.percentUsed}% used
                    </p>
                  </div>
                  <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
                    <div>
                      <dt className="text-xs text-slate-600">Limit</dt>
                      <dd className="font-semibold tabular-nums text-slate-900">{formatCents(b.limitCents)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-600">Spent</dt>
                      <dd className="font-semibold tabular-nums text-slate-900">{formatCents(b.spentCents)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-600">Remaining</dt>
                      <dd className={`font-semibold tabular-nums ${b.remainingCents < 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                        {formatCents(b.remainingCents)}
                      </dd>
                    </div>
                  </dl>
                </li>
              );
            })}
          </ul>
        ))}

      {editing && data && (
        <Modal title={editing === 'new' ? 'New budget' : 'Edit budget'} onClose={() => setEditing(null)}>
          <BudgetForm
            month={month}
            categories={data.categories}
            existing={data.budgets}
            initial={editing === 'new' ? undefined : editing}
            onCancel={() => setEditing(null)}
            onSaved={() => {
              setEditing(null);
              reload();
            }}
          />
        </Modal>
      )}

      {deleting && (
        <ConfirmDialog
          title="Delete budget?"
          busy={deletingBusy}
          onCancel={() => setDeleting(null)}
          onConfirm={confirmDelete}
          message={
            <p>
              Delete the {monthLabel(deleting.month)} budget for <strong>{deleting.categoryName}</strong>? Your
              transactions aren't affected.
            </p>
          }
        />
      )}
    </div>
  );
}
