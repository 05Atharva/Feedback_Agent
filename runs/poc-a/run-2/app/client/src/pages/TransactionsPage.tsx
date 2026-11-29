import { useCallback, useEffect, useMemo, useState } from "react";
import { api, errorMessage } from "../api/client";
import type { Category, Transaction, TransactionFilters, TransactionSort, TxType } from "../api/types";
import { Button, IconButton } from "../components/Button";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { EmptyState } from "../components/EmptyState";
import { FieldError, TextField, SelectField, controlClass } from "../components/Fields";
import { CategoryDot, ErrorBanner, LoadingState, PageHeader, TypeBadge } from "../components/Feedback";
import { DownloadIcon, PencilIcon, PlusIcon, SearchIcon, TrashIcon } from "../components/Icons";
import { Pagination } from "../components/Pagination";
import { TransactionFormModal } from "../components/TransactionFormModal";
import { useDebouncedValue } from "../hooks/useDebouncedValue";
import { useQuery } from "../hooks/useQuery";
import { useToast } from "../hooks/useToast";
import { downloadBlob } from "../lib/download";
import { formatDate } from "../lib/dates";
import { formatCents } from "../lib/money";

const PAGE_SIZE = 20;

interface FilterState {
  q: string;
  type: "" | TxType;
  categoryId: string;
  from: string;
  to: string;
  sort: TransactionSort;
}

const INITIAL: FilterState = { q: "", type: "", categoryId: "", from: "", to: "", sort: "-date" };

const cell = "px-4 py-3 align-middle md:table-cell";

export function TransactionsPage() {
  const toast = useToast();
  const [filters, setFilters] = useState<FilterState>(INITIAL);
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<Transaction | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const debouncedQ = useDebouncedValue(filters.q.trim(), 300);
  const rangeInvalid = Boolean(filters.from && filters.to && filters.from > filters.to);

  const apiFilters = useMemo<TransactionFilters>(
    () => ({
      q: debouncedQ || undefined,
      type: filters.type || undefined,
      categoryId: filters.categoryId ? Number(filters.categoryId) : undefined,
      from: rangeInvalid ? undefined : filters.from || undefined,
      to: rangeInvalid ? undefined : filters.to || undefined,
      sort: filters.sort,
    }),
    [debouncedQ, filters.type, filters.categoryId, filters.from, filters.to, filters.sort, rangeInvalid],
  );

  const fetcher = useCallback(() => api.listTransactions({ ...apiFilters, page, pageSize: PAGE_SIZE }), [apiFilters, page]);
  const list = useQuery(fetcher);
  const categoriesFetcher = useCallback(() => api.listCategories(), []);
  const categoriesQuery = useQuery(categoriesFetcher);
  const categories: Category[] = useMemo(() => categoriesQuery.data ?? [], [categoriesQuery.data]);
  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const filterCategories = useMemo(
    () => categories.filter((c) => !filters.type || c.type === filters.type),
    [categories, filters.type],
  );

  const update = (patch: Partial<FilterState>) => {
    setFilters((f) => ({ ...f, ...patch }));
    setPage(1);
  };

  const rows = list.data?.data ?? [];
  const total = list.data?.total ?? 0;
  const moreActive = [filters.categoryId, filters.from, filters.to, filters.sort !== "-date" ? "s" : ""].filter(Boolean).length;
  const hasFilters = Boolean(filters.q || filters.type || filters.categoryId || filters.from || filters.to);

  // If the current page became empty (e.g. after deleting its last row), step back.
  useEffect(() => {
    if (list.data && !list.loading && list.data.data.length === 0 && list.data.total > 0 && page > 1) {
      setPage(Math.max(1, Math.ceil(list.data.total / PAGE_SIZE)));
    }
  }, [list.data, list.loading, page]);

  const exportCsv = async () => {
    setExporting(true);
    try {
      const blob = await api.exportTransactionsCsv(apiFilters);
      downloadBlob(blob, "transactions.csv");
      toast.success("Export ready. Your CSV download has started.");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await api.deleteTransaction(deleting.id);
      toast.success("Transaction deleted.");
      setDeleting(null);
      list.reload();
    } catch (err) {
      toast.error(errorMessage(err));
      setDeleting(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Transactions"
        subtitle="Search, filter and manage everything you have recorded."
        actions={
          <>
            <Button variant="secondary" onClick={exportCsv} loading={exporting} icon={<DownloadIcon width={16} height={16} />}>
              Export CSV
            </Button>
            <Button onClick={() => setCreating(true)} icon={<PlusIcon width={16} height={16} />}>
              Add transaction
            </Button>
          </>
        }
      />

      <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr_1fr_1fr_1.2fr]">
          <div className="sm:col-span-2 xl:col-span-1">
            <label htmlFor="tx-search" className="mb-1.5 block text-sm font-medium text-slate-800">
              Search
            </label>
            <div className="relative">
              <SearchIcon width={16} height={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                id="tx-search"
                data-testid="search-input"
                type="search"
                placeholder="Description or notes"
                value={filters.q}
                onChange={(e) => update({ q: e.target.value })}
                className={`${controlClass} pl-9`}
              />
            </div>
          </div>
          <div className="sm:col-span-2 xl:col-span-1">
            <label htmlFor="tx-filter-type" className="mb-1.5 block text-sm font-medium text-slate-800">
              Show
            </label>
            <select
              id="tx-filter-type"
              data-testid="filter-type"
              value={filters.type}
              onChange={(e) => update({ type: e.target.value as FilterState["type"], categoryId: "" })}
              className={controlClass}
            >
              <option value="">All types</option>
              <option value="expense">Expense</option>
              <option value="income">Income</option>
            </select>
          </div>
          <button
            type="button"
            aria-expanded={filtersOpen}
            aria-controls="tx-more-filters"
            onClick={() => setFiltersOpen((o) => !o)}
            className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 shadow-sm hover:bg-slate-50 sm:col-span-2 md:hidden"
          >
            <span className="inline-flex items-center gap-2">
              Filters
              {moreActive > 0 && (
                <span
                  data-testid="filter-count"
                  className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-indigo-700 px-1.5 text-xs font-bold text-white"
                >
                  {moreActive}
                </span>
              )}
            </span>
          </button>
          <div
            id="tx-more-filters"
            data-testid="filters-panel"
            className={`${filtersOpen ? "grid" : "hidden"} gap-3 sm:col-span-2 sm:grid-cols-2 md:contents`}
          >
            <div>
              <label htmlFor="tx-filter-cat" className="mb-1.5 block text-sm font-medium text-slate-800">
                Group
              </label>
              <select
                id="tx-filter-cat"
                data-testid="filter-category"
                value={filters.categoryId}
                onChange={(e) => update({ categoryId: e.target.value })}
                className={controlClass}
              >
                <option value="">All categories</option>
                {filterCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <TextField label="From" type="date" value={filters.from} onChange={(e) => update({ from: e.target.value })} />
            <TextField label="To" type="date" value={filters.to} onChange={(e) => update({ to: e.target.value })} />
            <SelectField
              label="Sort by"
              value={filters.sort}
              onChange={(e) => update({ sort: e.target.value as TransactionSort })}
            >
              <option value="-date">Newest first</option>
              <option value="date">Oldest first</option>
              <option value="-amount">Highest amount</option>
              <option value="amount">Lowest amount</option>
            </SelectField>
          </div>
        </div>
        {hasFilters && (
          <div className="mt-3 flex justify-end">
            <Button variant="ghost" onClick={() => setFilters((f) => ({ ...INITIAL, sort: f.sort }))}>
              Clear filters
            </Button>
          </div>
        )}
        {rangeInvalid && <FieldError message="The start date must be on or before the end date." />}
      </div>

      {list.error && <ErrorBanner message={list.error} onRetry={list.reload} />}
      {!list.data && !list.error && <LoadingState label="Loading transactions…" />}

      {list.data && rows.length === 0 && !list.error && (
        <EmptyState
          title={hasFilters ? "No transactions match your filters" : "No transactions yet"}
          description={
            hasFilters
              ? "Try a different search, or clear the filters to see everything."
              : "Use Add transaction to record your first income or expense."
          }
        />
      )}

      {rows.length > 0 && (
        <div
          className={`overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-opacity ${list.loading ? "opacity-60" : ""}`}
          aria-busy={list.loading}
        >
          <table className="w-full text-left text-sm max-md:block">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600 max-md:sr-only">
              <tr>
                <th scope="col" className="px-4 py-3">Date</th>
                <th scope="col" className="px-4 py-3">Description</th>
                <th scope="col" className="px-4 py-3">Category</th>
                <th scope="col" className="px-4 py-3">Type</th>
                <th scope="col" className="px-4 py-3 text-right">Amount</th>
                <th scope="col" className="px-4 py-3 text-right"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 max-md:block">
              {rows.map((t) => {
                const cat = categoryById.get(t.categoryId);
                const income = t.type === "income";
                return (
                  <tr
                    key={t.id}
                    data-testid="transaction-row"
                    className="hover:bg-slate-50 max-md:grid max-md:grid-cols-[1fr_auto] max-md:items-center max-md:gap-x-3 max-md:px-4 max-md:py-3"
                  >
                    <td className={`${cell} whitespace-nowrap text-slate-600 max-md:order-5 max-md:p-0 max-md:text-xs`}>{formatDate(t.date)}</td>
                    <td className={`${cell} max-w-xs font-medium text-slate-900 max-md:order-1 max-md:max-w-none max-md:p-0`}>
                      <span className="block truncate">{t.description}</span>
                    </td>
                    <td className={`${cell} max-md:order-3 max-md:p-0 max-md:text-slate-700`}>
                      <span className="inline-flex items-center gap-2">
                        <CategoryDot color={cat?.color ?? "#94a3b8"} />
                        <span>{cat?.name ?? "—"}</span>
                      </span>
                    </td>
                    <td className={`${cell} max-md:order-4 max-md:justify-self-end max-md:p-0`}>
                      <TypeBadge type={t.type} />
                    </td>
                    <td
                      className={`${cell} text-right font-semibold tabular-nums max-md:order-2 max-md:p-0 ${income ? "text-emerald-800" : "text-rose-800"}`}
                    >
                      <span aria-hidden="true">{income ? "+" : "-"}</span>
                      <span>{formatCents(t.amountCents)}</span>
                    </td>
                    <td className={`${cell} whitespace-nowrap text-right max-md:order-6 max-md:justify-self-end max-md:p-0`}>
                      <IconButton label="Edit" onClick={() => setEditing(t)}>
                        <PencilIcon width={18} height={18} />
                      </IconButton>
                      <IconButton label="Delete" tone="danger" onClick={() => setDeleting(t)}>
                        <TrashIcon width={18} height={18} />
                      </IconButton>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {list.data && (total > 0 || page > 1) && (
        <div className="mt-4 rounded-2xl border border-slate-200 bg-white shadow-sm">
          <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPageChange={setPage} disabled={list.loading} />
        </div>
      )}

      {(creating || editing) && (
        <TransactionFormModal
          categories={categories}
          transaction={editing}
          onClose={() => {
            setCreating(false);
            setEditing(null);
          }}
          onSaved={() => {
            setCreating(false);
            setEditing(null);
            list.reload();
          }}
        />
      )}

      {deleting && (
        <ConfirmDialog
          title="Delete transaction?"
          message={`"${deleting.description}" for ${formatCents(deleting.amountCents)} will be permanently removed.`}
          busy={deleteBusy}
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  );
}
