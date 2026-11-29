import { useCallback, useState } from "react";
import { api, errorMessage } from "../api/client";
import type { Category, TxType } from "../api/types";
import { Button, IconButton } from "../components/Button";
import { CategoryFormModal } from "../components/CategoryFormModal";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { EmptyState } from "../components/EmptyState";
import { Card, ErrorBanner, LoadingState, PageHeader, TypeBadge } from "../components/Feedback";
import { PencilIcon, PlusIcon, TrashIcon } from "../components/Icons";
import { useQuery } from "../hooks/useQuery";
import { useToast } from "../hooks/useToast";

type Filter = "all" | TxType;

const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "expense", label: "Expense" },
  { value: "income", label: "Income" },
];

function CategoryGroup(props: {
  heading: string;
  items: Category[];
  onEdit: (c: Category) => void;
  onDelete: (c: Category) => void;
}) {
  return (
    <Card className="p-0">
      <h2 className="flex items-center justify-between border-b border-slate-100 px-5 py-4 text-sm font-semibold uppercase tracking-wide text-slate-600">
        <span>{props.heading}</span>
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">{props.items.length}</span>
      </h2>
      {props.items.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-slate-600">Nothing here yet.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {props.items.map((c) => (
            <li key={c.id} data-testid="category-row" className="flex items-center gap-3 px-5 py-3">
              <span
                aria-hidden="true"
                className="h-8 w-8 shrink-0 rounded-lg ring-1 ring-black/10"
                style={{ backgroundColor: c.color }}
                data-testid="category-swatch"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-slate-900">{c.name}</p>
                <p className="font-mono text-xs text-slate-600">{c.color}</p>
              </div>
              <TypeBadge type={c.type} />
              <div className="flex shrink-0">
                <IconButton label="Edit" onClick={() => props.onEdit(c)}>
                  <PencilIcon width={18} height={18} />
                </IconButton>
                <IconButton label="Delete" tone="danger" onClick={() => props.onDelete(c)}>
                  <TrashIcon width={18} height={18} />
                </IconButton>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function CategoriesPage() {
  const toast = useToast();
  const fetcher = useCallback(() => api.listCategories(), []);
  const { data, error, loading, reload } = useQuery(fetcher);
  const [filter, setFilter] = useState<Filter>("all");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);
  const [busy, setBusy] = useState(false);

  const all = data ?? [];
  const expense = all.filter((c) => c.type === "expense");
  const income = all.filter((c) => c.type === "income");
  const visibleCount = filter === "all" ? all.length : filter === "expense" ? expense.length : income.length;

  const confirmDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await api.deleteCategory(deleting.id);
      toast.success("Category deleted.");
      reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
      setDeleting(null);
    }
  };

  return (
    <div>
      <PageHeader
        title="Categories"
        subtitle="Group your income and spending."
        actions={
          <Button onClick={() => setCreating(true)} icon={<PlusIcon width={16} height={16} />}>
            Add category
          </Button>
        }
      />

      <div role="group" aria-label="Filter list by kind" className="mb-5 inline-flex rounded-xl bg-slate-200/70 p-1">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            aria-pressed={filter === f.value}
            onClick={() => setFilter(f.value)}
            className={`min-h-9 rounded-lg px-4 text-sm font-semibold transition-colors ${
              filter === f.value ? "bg-white text-indigo-700 shadow-sm" : "text-slate-700 hover:text-slate-900"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {error && <ErrorBanner message={error} onRetry={reload} />}
      {!data && !error && <LoadingState label="Loading categories…" />}

      {data && visibleCount === 0 && (
        <EmptyState
          title="No categories yet"
          description="Categories keep your transactions organised. Use Add category to create your first one."
        />
      )}

      {data && visibleCount > 0 && (
        <div className={`grid gap-6 transition-opacity ${filter === "all" ? "lg:grid-cols-2" : ""} ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
          {filter !== "income" && <CategoryGroup heading="Expense categories" items={expense} onEdit={setEditing} onDelete={setDeleting} />}
          {filter !== "expense" && <CategoryGroup heading="Income categories" items={income} onEdit={setEditing} onDelete={setDeleting} />}
        </div>
      )}

      {(creating || editing) && (
        <CategoryFormModal
          category={editing}
          onClose={() => {
            setCreating(false);
            setEditing(null);
          }}
          onSaved={() => {
            setCreating(false);
            setEditing(null);
            reload();
          }}
        />
      )}

      {deleting && (
        <ConfirmDialog
          title="Delete category?"
          message={`"${deleting.name}" will be removed. Categories that are used by transactions or budgets cannot be deleted.`}
          busy={busy}
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  );
}
