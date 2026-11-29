import { useState } from 'react';
import { api, type Category } from '../api';
import { CategoryForm } from '../components/CategoryForm';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EditIcon, PlusIcon, TrashIcon } from '../components/icons';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';
import { Button, Card, EmptyState, ErrorAlert, IconButton, LoadingBlock, PageHeader } from '../components/ui';
import { useCategories } from '../hooks/useCategories';
import { errorMessage } from '../hooks/useQuery';

type Dialog = { kind: 'form'; category?: Category } | { kind: 'delete'; category: Category } | null;

function Group({ title, items, onEdit, onDelete }: { title: string; items: Category[]; onEdit: (c: Category) => void; onDelete: (c: Category) => void }) {
  return (
    <Card className="overflow-hidden">
      <h2 className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3 text-sm font-semibold text-slate-800">
        {title}
        <span className="rounded-full bg-white px-2 py-0.5 text-xs font-medium text-slate-600 ring-1 ring-slate-200">{items.length}</span>
      </h2>
      {items.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-slate-600">No categories of this type yet.</p>
      ) : (
        <ul>
          {items.map((c) => (
            <li key={c.id} data-testid="category-row" className="flex items-center gap-3 border-b border-slate-100 px-5 py-3 last:border-0 hover:bg-slate-50">
              <span className="h-6 w-6 shrink-0 rounded-md ring-1 ring-black/10" style={{ backgroundColor: c.color }} aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-900">{c.name}</p>
                <p className="font-mono text-xs text-slate-600">{c.color}</p>
              </div>
              <IconButton label="Edit" onClick={() => onEdit(c)}>
                <EditIcon className="h-4 w-4" />
              </IconButton>
              <IconButton label="Delete" danger onClick={() => onDelete(c)}>
                <TrashIcon className="h-4 w-4" />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function Categories() {
  const toast = useToast();
  const list = useCategories();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [deleting, setDeleting] = useState(false);

  const items = list.data ?? [];
  const expense = items.filter((c) => c.type === 'expense');
  const income = items.filter((c) => c.type === 'income');

  async function confirmDelete() {
    if (dialog?.kind !== 'delete') return;
    setDeleting(true);
    try {
      await api.categories.remove(dialog.category.id);
      toast.success('Category deleted');
      list.reload();
    } catch (err) {
      // e.g. 409 CATEGORY_IN_USE: show the server's own message.
      toast.error(errorMessage(err));
    } finally {
      setDeleting(false);
      setDialog(null);
    }
  }

  return (
    <>
      <PageHeader
        title="Categories"
        description="Organize income and spending with colored categories."
        actions={
          <Button variant="primary" onClick={() => setDialog({ kind: 'form' })}>
            <PlusIcon className="h-4 w-4" />
            Add category
          </Button>
        }
      />

      {list.error && (
        <div className="mb-4">
          <ErrorAlert message={list.error.message} onRetry={list.reload} />
        </div>
      )}

      {list.loading && !list.data ? (
        <LoadingBlock label="Loading categories" />
      ) : list.data && items.length === 0 ? (
        <Card>
          <EmptyState title="No categories yet" message="Create categories such as Groceries or Salary, then use them on transactions and budgets." />
        </Card>
      ) : list.data ? (
        <div className={`grid gap-6 lg:grid-cols-2 ${list.loading ? 'opacity-60' : ''}`} aria-busy={list.loading}>
          <Group title="Expense categories" items={expense} onEdit={(c) => setDialog({ kind: 'form', category: c })} onDelete={(c) => setDialog({ kind: 'delete', category: c })} />
          <Group title="Income categories" items={income} onEdit={(c) => setDialog({ kind: 'form', category: c })} onDelete={(c) => setDialog({ kind: 'delete', category: c })} />
        </div>
      ) : null}

      {dialog?.kind === 'form' && (
        <Modal title={dialog.category ? 'Edit category' : 'New category'} onClose={() => setDialog(null)} size="sm">
          <CategoryForm
            category={dialog.category}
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
          title="Delete category"
          message={`Delete the category "${dialog.category.name}"? This cannot be undone.`}
          busy={deleting}
          onConfirm={confirmDelete}
          onCancel={() => setDialog(null)}
        />
      )}
    </>
  );
}
