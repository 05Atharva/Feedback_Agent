import { useCallback, useState } from 'react';
import { api, errorMessage } from '../api/client';
import { CategoryForm } from '../components/CategoryForm';
import { ConfirmDialog, Modal } from '../components/Modal';
import { useToast } from '../components/Toast';
import { PencilIcon, PlusIcon, TagIcon, TrashIcon } from '../components/icons';
import {
  Button,
  ColorDot,
  EmptyState,
  ErrorState,
  IconButton,
  LoadingBlock,
  PageHeader,
  Skeleton,
  TypeBadge,
  cardClass,
} from '../components/ui';
import { useDocumentTitle, useQuery } from '../hooks/hooks';
import type { Category, TxType } from '../types';

type Filter = 'all' | TxType;

const filters: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'expense', label: 'Expense' },
  { value: 'income', label: 'Income' },
];

export default function Categories() {
  useDocumentTitle('Categories');
  const toast = useToast();
  const fetcher = useCallback(() => api.listCategories(), []);
  const { data, error, loading, reload } = useQuery(fetcher);
  const [filter, setFilter] = useState<Filter>('all');
  const [editing, setEditing] = useState<Category | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const all = data ?? [];
  const groups = (['expense', 'income'] as const)
    .filter((t) => filter === 'all' || filter === t)
    .map((t) => ({ type: t, items: all.filter((c) => c.type === t) }));
  const visibleCount = groups.reduce((n, g) => n + g.items.length, 0);

  async function confirmDelete() {
    if (!deleting) return;
    setDeletingBusy(true);
    try {
      await api.deleteCategory(deleting.id);
      toast.success(`Category "${deleting.name}" deleted`);
      setDeleting(null);
      reload();
    } catch (err) {
      // e.g. CATEGORY_IN_USE: show the server's message and close the dialog so it is visible.
      toast.error(errorMessage(err));
      setDeleting(null);
    } finally {
      setDeletingBusy(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Categories"
        description="Organize your income and spending."
        actions={
          <Button variant="primary" icon={<PlusIcon />} onClick={() => setEditing('new')}>
            Add category
          </Button>
        }
      />

      <div role="group" aria-label="Show categories" className="mb-4 inline-flex rounded-lg bg-slate-200/70 p-1">
        {filters.map((f) => (
          <button
            key={f.value}
            type="button"
            aria-pressed={filter === f.value}
            onClick={() => setFilter(f.value)}
            className={`rounded-md px-4 py-1.5 text-sm font-medium transition-colors ${
              filter === f.value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-700 hover:text-slate-900'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {loading && (
        <LoadingBlock label="Loading categories">
          <div className="space-y-3">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-14 rounded-xl" />
            ))}
          </div>
        </LoadingBlock>
      )}
      {!loading && error !== undefined && <ErrorState message={errorMessage(error)} onRetry={reload} />}

      {!loading && data && (
        <>
          {all.length === 0 ? (
            <div className={cardClass}>
              <EmptyState
                icon={<TagIcon className="h-6 w-6" />}
                title="No categories yet"
                description="Use Add category to create categories like Groceries or Salary and start organizing your transactions."
              />
            </div>
          ) : visibleCount === 0 ? (
            <div className={cardClass}>
              <EmptyState title={`No ${filter} categories`} description="Add one to get started." />
            </div>
          ) : (
            <div className="space-y-6">
              {groups
                .filter((g) => g.items.length > 0)
                .map((g) => (
                  <section key={g.type} aria-labelledby={`group-${g.type}`}>
                    <h2 id={`group-${g.type}`} className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-600">
                      {g.type === 'expense' ? 'Expense categories' : 'Income categories'}{' '}
                      <span className="font-normal normal-case">({g.items.length})</span>
                    </h2>
                    <ul className={`${cardClass} divide-y divide-slate-100`}>
                      {g.items.map((c) => (
                        <li key={c.id} data-testid="category-row" className="flex items-center gap-3 px-4 py-3">
                          <ColorDot color={c.color} className="h-5 w-5" />
                          <span className="min-w-0 flex-1 truncate font-medium text-slate-900">{c.name}</span>
                          <span className="hidden sm:inline">
                            <TypeBadge type={c.type} />
                          </span>
                          <span className="hidden font-mono text-xs uppercase text-slate-600 sm:inline">{c.color}</span>
                          <div className="flex items-center">
                            <IconButton label="Edit" onClick={() => setEditing(c)}>
                              <PencilIcon />
                            </IconButton>
                            <IconButton label="Delete" tone="danger" onClick={() => setDeleting(c)}>
                              <TrashIcon />
                            </IconButton>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
            </div>
          )}
        </>
      )}

      {editing && (
        <Modal title={editing === 'new' ? 'New category' : 'Edit category'} onClose={() => setEditing(null)}>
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
          busy={deletingBusy}
          onCancel={() => setDeleting(null)}
          onConfirm={confirmDelete}
          message={
            <p>
              Delete the category <strong>{deleting.name}</strong>? This can't be undone. Categories that are used
              by transactions or budgets can't be deleted.
            </p>
          }
        />
      )}
    </div>
  );
}
