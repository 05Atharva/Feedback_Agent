import { useState } from 'react';
import { api } from '../api/client';
import type { Category, CategoryType } from '../api/types';
import { Button, IconButton } from '../components/Button';
import { Card, PageHeader } from '../components/Card';
import { CategoryDot } from '../components/CategoryDot';
import { CategoryForm } from '../components/CategoryForm';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState, ErrorState } from '../components/EmptyState';
import { PencilIcon, PlusIcon, TrashIcon } from '../components/icons';
import { Modal } from '../components/Modal';
import { PageLoading } from '../components/Spinner';
import { useToast } from '../components/Toast';
import { useCategories } from '../hooks/useCategories';
import { errorMessage } from '../lib/serverErrors';

const GROUPS: { type: CategoryType; title: string }[] = [
  { type: 'expense', title: 'Expense categories' },
  { type: 'income', title: 'Income categories' },
];

export function CategoriesPage() {
  const toast = useToast();
  const categories = useCategories();
  const [editing, setEditing] = useState<Category | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);
  const [busy, setBusy] = useState(false);

  const list = categories.data ?? [];

  const confirmDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await api.deleteCategory(deleting.id);
      toast.success(`Category "${deleting.name}" deleted`);
      categories.reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
      setDeleting(null);
    }
  };

  return (
    <>
      <PageHeader title="Categories" subtitle="Organise income and spending with colour-coded categories">
        <Button onClick={() => setEditing('new')}>
          <PlusIcon width={16} height={16} />
          Add category
        </Button>
      </PageHeader>

      {categories.error && !categories.data ? (
        <Card>
          <ErrorState message={categories.error.message} onRetry={categories.reload} />
        </Card>
      ) : categories.loading && !categories.data ? (
        <PageLoading label="Loading categories" />
      ) : list.length === 0 ? (
        <Card>
          <EmptyState
            title="No categories yet"
            message="Use the Add category button above to create categories such as Groceries or Salary."
          />
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {GROUPS.map(({ type, title }) => {
            const items = list.filter((c) => c.type === type);
            return (
              <Card key={type} className="overflow-hidden">
                <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                  <h2 className="text-base font-semibold text-slate-900">{title}</h2>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">{items.length}</span>
                </div>
                {items.length === 0 ? (
                  <p className="px-5 py-8 text-center text-sm text-slate-600">No {type} categories yet.</p>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {items.map((c) => (
                      <li key={c.id} data-testid="category-row" className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50">
                        <span
                          aria-hidden="true"
                          className="h-6 w-6 shrink-0 rounded-md ring-1 ring-black/10"
                          style={{ backgroundColor: c.color }}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-slate-900">{c.name}</span>
                          <span className="flex items-center gap-1.5 font-mono text-xs text-slate-600">
                            <CategoryDot color={c.color} size={6} />
                            {c.color}
                          </span>
                        </span>
                        <IconButton label="Edit" onClick={() => setEditing(c)}>
                          <PencilIcon />
                        </IconButton>
                        <IconButton label="Delete" tone="danger" onClick={() => setDeleting(c)}>
                          <TrashIcon />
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
        <Modal title={editing === 'new' ? 'Add category' : 'Edit category'} onClose={() => setEditing(null)} size="sm">
          <CategoryForm
            category={editing === 'new' ? undefined : editing}
            onCancel={() => setEditing(null)}
            onSaved={() => {
              setEditing(null);
              categories.reload();
            }}
          />
        </Modal>
      )}
      {deleting && (
        <ConfirmDialog
          title="Delete category"
          message={`Delete the category "${deleting.name}"? This cannot be undone.`}
          busy={busy}
          onCancel={() => setDeleting(null)}
          onConfirm={confirmDelete}
        />
      )}
    </>
  );
}
