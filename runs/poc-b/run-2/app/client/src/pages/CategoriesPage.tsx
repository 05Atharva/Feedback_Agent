import { useState } from 'react';
import { api, errorMessage } from '../api/client';
import { CategoryForm } from '../components/CategoryForm';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PageHeader } from '../components/Layout';
import { Modal } from '../components/Modal';
import { EmptyState, ErrorState, LoadingState } from '../components/states';
import { useToast } from '../components/Toast';
import { PencilIcon, PlusIcon, TrashIcon } from '../components/icons';
import { useAsyncData } from '../hooks/useAsyncData';
import type { Category, TxType } from '../types';

type Filter = TxType | 'all';

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'expense', label: 'Expense' },
  { value: 'income', label: 'Income' },
];

function Swatch({ color }: { color: string }) {
  return <span aria-hidden="true" className="h-8 w-8 shrink-0 rounded-lg ring-1 ring-black/10" style={{ backgroundColor: color }} />;
}

export default function CategoriesPage() {
  const toast = useToast();
  const [filter, setFilter] = useState<Filter>('all');
  const [editing, setEditing] = useState<Category | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);
  const [busy, setBusy] = useState(false);
  const { data, loading, error, reload } = useAsyncData(() => api.categories.list(), []);

  const categories = data ?? [];
  const groups = (['expense', 'income'] as const)
    .filter((t) => filter === 'all' || filter === t)
    .map((t) => ({ type: t, items: categories.filter((c) => c.type === t) }));

  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    try {
      await api.categories.remove(deleting.id);
      toast.success('Category deleted');
      setDeleting(null);
      reload();
    } catch (err) {
      setDeleting(null);
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Categories"
        subtitle="Organize your income and spending."
        actions={
          <button type="button" className="btn-primary" onClick={() => setEditing('new')}>
            <PlusIcon width={18} height={18} />
            Add category
          </button>
        }
      />

      <div role="group" aria-label="Kind filter" className="mb-4 inline-flex rounded-lg border border-slate-300 bg-white p-1 shadow-sm">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            aria-pressed={filter === f.value}
            onClick={() => setFilter(f.value)}
            className={`rounded-md px-4 py-1.5 text-sm font-semibold transition-colors ${
              filter === f.value ? 'bg-brand-600 text-white' : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : loading && !data ? (
        <LoadingState label="Loading categories…" />
      ) : categories.length === 0 ? (
        <div className="card">
          <EmptyState title="No categories yet">Create categories such as Groceries or Salary to start organizing transactions.</EmptyState>
        </div>
      ) : (
        <div className="space-y-6">
          {groups.map(({ type, items }) => (
            <section key={type} aria-labelledby={`group-${type}`}>
              <h2 id={`group-${type}`} className="mb-2 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-slate-600">
                {type === 'expense' ? 'Expense categories' : 'Income categories'}
                <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs text-slate-700">{items.length}</span>
              </h2>
              {items.length === 0 ? (
                <div className="card">
                  <EmptyState title={`No ${type} categories`} />
                </div>
              ) : (
                <ul className="card divide-y divide-slate-100">
                  {items.map((c) => (
                    <li key={c.id} data-testid="category-row" className="flex items-center gap-3 px-4 py-3">
                      <Swatch color={c.color} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-slate-900">{c.name}</p>
                        <p className="font-mono text-xs text-slate-600">{c.color}</p>
                      </div>
                      <div className="flex gap-1">
                        <button type="button" className="icon-btn" aria-label="Edit" title="Edit" onClick={() => setEditing(c)}>
                          <PencilIcon />
                        </button>
                        <button type="button" className="icon-btn hover:text-rose-700" aria-label="Delete" title="Delete" onClick={() => setDeleting(c)}>
                          <TrashIcon />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      )}

      {editing && (
        <Modal title={editing === 'new' ? 'Add category' : 'Edit category'} onClose={() => setEditing(null)} size="sm">
          <CategoryForm
            initial={editing === 'new' ? undefined : editing}
            defaultType={filter === 'income' ? 'income' : 'expense'}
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
          title="Delete category?"
          message={`“${deleting.name}” will be permanently removed. Categories that are used by transactions or budgets cannot be deleted.`}
          busy={busy}
          onCancel={() => setDeleting(null)}
          onConfirm={confirmDelete}
        />
      )}
    </div>
  );
}
