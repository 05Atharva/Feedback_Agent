import { useCallback, useState } from 'react';
import { api, errorMessage } from '../api/client';
import type { Category, CategoryInput, TxType } from '../api/types';
import { Button, IconButton } from '../components/Button';
import { CategoryForm } from '../components/CategoryForm';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { PencilIcon, PlusIcon, TrashIcon } from '../components/icons';
import { Modal } from '../components/Modal';
import { Card, PageHeader } from '../components/PageHeader';
import { LoadingBlock } from '../components/Spinner';
import { useToast } from '../components/Toast';
import { useAsyncData } from '../hooks/useAsyncData';

const GROUPS: { type: TxType; title: string; empty: string }[] = [
  { type: 'expense', title: 'Expense categories', empty: 'No expense categories yet.' },
  { type: 'income', title: 'Income categories', empty: 'No income categories yet.' },
];

export default function CategoriesPage() {
  const toast = useToast();
  const fetchCategories = useCallback(() => api.categories(), []);
  const { data, error, loading, reload } = useAsyncData(fetchCategories);
  const [editing, setEditing] = useState<Category | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const save = async (input: CategoryInput) => {
    if (editing && editing !== 'new') {
      await api.updateCategory(editing.id, { name: input.name, color: input.color });
      toast.success('Category updated');
    } else {
      await api.createCategory(input);
      toast.success('Category added');
    }
    setEditing(null);
    reload();
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await api.deleteCategory(deleting.id);
      toast.success('Category deleted');
      reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setDeleteBusy(false);
      setDeleting(null);
    }
  };

  return (
    <div>
      <PageHeader
        title="Categories"
        subtitle="Organize income and spending into color-coded groups"
        actions={
          <Button variant="primary" onClick={() => setEditing('new')} icon={<PlusIcon width={18} height={18} />}>
            Add category
          </Button>
        }
      />

      {loading && !data && <LoadingBlock label="Loading categories..." />}
      {error && !loading && (
        <Card>
          <ErrorState message={errorMessage(error)} onRetry={reload} />
        </Card>
      )}
      {data && data.length === 0 && !error && (
        <Card>
          <EmptyState title="No categories yet" description="Use the add button above to create categories such as Groceries or Salary." />
        </Card>
      )}
      {data && data.length > 0 && (
        <div aria-busy={loading} className={`grid gap-6 lg:grid-cols-2 ${loading ? 'opacity-60' : ''}`}>
          {GROUPS.map((g) => {
            const items = data.filter((c) => c.type === g.type);
            return (
              <Card key={g.type}>
                <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                  <h2 className="text-base font-semibold text-slate-900">{g.title}</h2>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">{items.length}</span>
                </div>
                {items.length === 0 ? (
                  <p className="px-5 py-8 text-center text-sm text-slate-600">{g.empty}</p>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {items.map((c) => (
                      <li key={c.id} data-testid="category-row" className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50">
                        <span
                          className="h-6 w-6 shrink-0 rounded-md ring-1 ring-inset ring-black/10"
                          style={{ backgroundColor: c.color }}
                          role="img"
                          aria-label={`Color ${c.color}`}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-slate-900">{c.name}</p>
                          <p className="text-xs text-slate-600">{c.color}</p>
                        </div>
                        <IconButton aria-label="Edit" onClick={() => setEditing(c)}>
                          <PencilIcon width={18} height={18} />
                        </IconButton>
                        <IconButton aria-label="Delete" tone="danger" onClick={() => setDeleting(c)}>
                          <TrashIcon width={18} height={18} />
                        </IconButton>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {editing && (
        <Modal title={editing === 'new' ? 'New category' : 'Edit category'} onClose={() => setEditing(null)}>
          <CategoryForm initial={editing === 'new' ? undefined : editing} onSubmit={save} onCancel={() => setEditing(null)} />
        </Modal>
      )}
      {deleting && (
        <ConfirmDialog
          title="Are you sure?"
          message={`This will permanently remove the category "${deleting.name}". Categories that are used by transactions or budgets cannot be deleted.`}
          busy={deleteBusy}
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  );
}
