import { useMemo, useState } from 'react';
import { api, errorMessage } from '../api/client';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PageHeader } from '../components/Layout';
import { Modal } from '../components/Modal';
import { EmptyState, ErrorState, LoadingState, Spinner } from '../components/states';
import { useToast } from '../components/Toast';
import { TransactionForm } from '../components/TransactionForm';
import { ChevronLeftIcon, ChevronRightIcon, DownloadIcon, PencilIcon, PlusIcon, TrashIcon } from '../components/icons';
import { useAsyncData } from '../hooks/useAsyncData';
import { useDebounced } from '../hooks/useDebounced';
import { formatCents, formatDate } from '../lib/format';
import type { Category, Paged, Transaction, TransactionFilters, TxType } from '../types';

export const PAGE_SIZE = 20;

const SORTS: { value: NonNullable<TransactionFilters['sort']>; label: string }[] = [
  { value: '-date', label: 'Newest first' },
  { value: 'date', label: 'Oldest first' },
  { value: '-amount', label: 'Highest amount' },
  { value: 'amount', label: 'Lowest amount' },
];

export function CategoryDot({ color, className = '' }: { color: string; className?: string }) {
  return <span aria-hidden="true" className={`inline-block h-3 w-3 shrink-0 rounded-full ring-1 ring-black/10 ${className}`} style={{ backgroundColor: color }} />;
}

export function TypeBadge({ type }: { type: TxType }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${
        type === 'income' ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'
      }`}
    >
      {type === 'income' ? 'Income' : 'Expense'}
    </span>
  );
}

export default function TransactionsPage() {
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [type, setType] = useState<TxType | ''>('');
  const [categoryId, setCategoryId] = useState<number | ''>('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sort, setSort] = useState<NonNullable<TransactionFilters['sort']>>('-date');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Transaction | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Transaction | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [exporting, setExporting] = useState(false);

  const q = useDebounced(search, 300);
  const rangeInvalid = Boolean(from && to && from > to);
  const filters: TransactionFilters = useMemo(() => ({ q, type, categoryId, from, to, sort }), [q, type, categoryId, from, to, sort]);

  const categories = useAsyncData(() => api.categories.list(), []);
  const list = useAsyncData<Paged<Transaction>>(
    () =>
      rangeInvalid
        ? Promise.resolve({ data: [], page: 1, pageSize: PAGE_SIZE, total: 0 })
        : api.transactions.list(filters, page, PAGE_SIZE),
    [filters, page, rangeInvalid],
  );

  const catById = useMemo(() => new Map((categories.data ?? []).map((c) => [c.id, c] as const)), [categories.data]);
  const filterCategories = useMemo(
    () => (categories.data ?? []).filter((c) => !type || c.type === type),
    [categories.data, type],
  );

  const total = list.data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const rows = list.data?.data ?? [];
  const hasFilters = Boolean(q || type || categoryId || from || to);

  function change<T>(setter: (v: T) => void) {
    return (v: T) => {
      setter(v);
      setPage(1);
    };
  }

  function clearFilters() {
    setSearch('');
    setType('');
    setCategoryId('');
    setFrom('');
    setTo('');
    setPage(1);
  }

  async function confirmDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await api.transactions.remove(deleting.id);
      toast.success('Transaction deleted');
      setDeleting(null);
      if (rows.length === 1 && page > 1) setPage(page - 1);
      else list.reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setDeleteBusy(false);
    }
  }

  async function exportCsv() {
    if (rangeInvalid) {
      toast.error('The start date must be on or before the end date.');
      return;
    }
    setExporting(true);
    try {
      const blob = await api.transactions.exportCsv(filters);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'transactions.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success('CSV export downloaded');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setExporting(false);
    }
  }

  const noCategories = categories.data !== undefined && categories.data.length === 0;

  return (
    <div>
      <PageHeader
        title="Transactions"
        subtitle="Every income and expense you have recorded."
        actions={
          <>
            <button type="button" className="btn-secondary" onClick={exportCsv} disabled={exporting}>
              {exporting ? <Spinner className="h-4 w-4" /> : <DownloadIcon width={18} height={18} />}
              Export CSV
            </button>
            <button type="button" className="btn-primary" onClick={() => setEditing('new')}>
              <PlusIcon width={18} height={18} />
              Add transaction
            </button>
          </>
        }
      />

      <section aria-label="Filters" className="card mb-4 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6">
        <div className="sm:col-span-2 lg:col-span-2">
          <label htmlFor="tx-search" className="sr-only">
            Search
          </label>
          <input
            id="tx-search"
            data-testid="search-input"
            type="search"
            className="input"
            placeholder="Search description or notes"
            value={search}
            onChange={(e) => change(setSearch)(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="tx-type" className="sr-only">
            Kind filter
          </label>
          <select
            id="tx-type"
            data-testid="filter-type"
            className="input"
            value={type}
            onChange={(e) => {
              const next = e.target.value as TxType | '';
              setType(next);
              if (next && categoryId !== '' && catById.get(categoryId)?.type !== next) setCategoryId('');
              setPage(1);
            }}
          >
            <option value="">All types</option>
            <option value="expense">Expense</option>
            <option value="income">Income</option>
          </select>
        </div>
        <div>
          <label htmlFor="tx-category" className="sr-only">
            Group filter
          </label>
          <select
            id="tx-category"
            data-testid="filter-category"
            className="input"
            value={categoryId}
            onChange={(e) => change(setCategoryId)(e.target.value === '' ? '' : Number(e.target.value))}
          >
            <option value="">All categories</option>
            {filterCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="tx-from" className="sr-only">
            From
          </label>
          <input id="tx-from" data-testid="filter-from" type="date" className="input" title="From" value={from} onChange={(e) => change(setFrom)(e.target.value)} />
        </div>
        <div>
          <label htmlFor="tx-to" className="sr-only">
            To
          </label>
          <input id="tx-to" data-testid="filter-to" type="date" className="input" title="To" value={to} onChange={(e) => change(setTo)(e.target.value)} />
        </div>
        <div className="sm:col-span-2 lg:col-span-3">
          <label htmlFor="tx-sort" className="sr-only">
            Sort order
          </label>
          <select id="tx-sort" data-testid="sort-select" className="input" value={sort} onChange={(e) => change(setSort)(e.target.value as typeof sort)}>
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                Sort: {s.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center sm:col-span-2 lg:col-span-3 lg:justify-end">
          {hasFilters && (
            <button type="button" className="text-sm font-semibold text-brand-700 underline-offset-2 hover:underline" onClick={clearFilters}>
              Clear filters
            </button>
          )}
        </div>
        {rangeInvalid && (
          <p role="alert" className="text-sm font-medium text-rose-700 sm:col-span-2 lg:col-span-6">
            The start date must be on or before the end date.
          </p>
        )}
      </section>

      <div className="card overflow-hidden" aria-busy={list.loading}>
        {list.error ? (
          <div className="p-4">
            <ErrorState message={list.error} onRetry={list.reload} />
          </div>
        ) : list.loading && !list.data ? (
          <LoadingState label="Loading transactions…" />
        ) : rows.length === 0 ? (
          hasFilters ? (
            <EmptyState title="No matching transactions">Try changing or clearing the filters.</EmptyState>
          ) : (
            <EmptyState title="No transactions yet">
              {noCategories
                ? 'Create a category first, then record your first income or expense.'
                : 'Record your first income or expense to see it here.'}
            </EmptyState>
          )
        ) : (
          <table className={`w-full text-sm transition-opacity ${list.loading ? 'opacity-60' : ''}`}>
            <caption className="sr-only">Transactions</caption>
            <thead className="hidden border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-600 md:table-header-group">
              <tr>
                <th scope="col" className="px-4 py-3">Date</th>
                <th scope="col" className="px-4 py-3">Description</th>
                <th scope="col" className="px-4 py-3">Category</th>
                <th scope="col" className="px-4 py-3">Type</th>
                <th scope="col" className="px-4 py-3 text-right">Amount</th>
                <th scope="col" className="w-24 px-4 py-3"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="block divide-y divide-slate-100 md:table-row-group">
              {rows.map((t) => {
                const cat: Category | undefined = catById.get(t.categoryId);
                return (
                  <tr
                    key={t.id}
                    data-testid="transaction-row"
                    className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 px-4 py-3 hover:bg-slate-50 md:table-row"
                  >
                    <td className="order-3 text-xs text-slate-600 md:table-cell md:px-4 md:py-3 md:text-sm">{formatDate(t.date)}</td>
                    <td className="order-1 min-w-0 md:table-cell md:px-4 md:py-3">
                      <div className="truncate font-medium text-slate-900">{t.description}</div>
                      {t.notes && <div className="truncate text-xs text-slate-600">{t.notes}</div>}
                    </td>
                    <td className="order-4 md:table-cell md:px-4 md:py-3">
                      <span className="inline-flex items-center gap-2 text-slate-800">
                        <CategoryDot color={cat?.color ?? '#94a3b8'} />
                        {cat?.name ?? 'Unknown category'}
                      </span>
                    </td>
                    <td className="order-5 md:table-cell md:px-4 md:py-3">
                      <TypeBadge type={t.type} />
                    </td>
                    <td
                      className={`order-2 text-right font-semibold tabular-nums md:table-cell md:px-4 md:py-3 ${
                        t.type === 'income' ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {formatCents(t.amountCents)}
                    </td>
                    <td className="order-6 md:table-cell md:px-4 md:py-3">
                      <div className="flex justify-end gap-1">
                        <button type="button" className="icon-btn" aria-label="Edit" title="Edit" onClick={() => setEditing(t)}>
                          <PencilIcon />
                        </button>
                        <button type="button" className="icon-btn hover:text-rose-700" aria-label="Delete" title="Delete" onClick={() => setDeleting(t)}>
                          <TrashIcon />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {list.data && total > 0 && (
          <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-4 py-3">
            <p className="text-sm text-slate-600" aria-live="polite">
              {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} of {total}
              <span className="hidden sm:inline"> · Page {page} of {pageCount}</span>
            </p>
            <div className="flex gap-2">
              <button type="button" data-testid="pagination-prev" className="btn-secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                <ChevronLeftIcon width={16} height={16} />
                Previous
              </button>
              <button type="button" data-testid="pagination-next" className="btn-secondary" disabled={page >= pageCount} onClick={() => setPage(page + 1)}>
                Next
                <ChevronRightIcon width={16} height={16} />
              </button>
            </div>
          </div>
        )}
      </div>

      {editing && (
        <Modal title={editing === 'new' ? 'Add transaction' : 'Edit transaction'} onClose={() => setEditing(null)}>
          <TransactionForm
            categories={categories.data ?? []}
            initial={editing === 'new' ? undefined : editing}
            onCancel={() => setEditing(null)}
            onSaved={() => {
              setEditing(null);
              list.reload();
            }}
          />
        </Modal>
      )}
      {deleting && (
        <ConfirmDialog
          title="Delete transaction?"
          message={`“${deleting.description}” (${formatCents(deleting.amountCents)}) will be permanently removed.`}
          busy={deleteBusy}
          onCancel={() => setDeleting(null)}
          onConfirm={confirmDelete}
        />
      )}
    </div>
  );
}
