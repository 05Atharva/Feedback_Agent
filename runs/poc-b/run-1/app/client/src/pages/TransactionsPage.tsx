import { useMemo, useState } from 'react';
import { api } from '../api/client';
import type { CategoryType, SortKey, Transaction, TransactionQuery } from '../api/types';
import { Button, IconButton } from '../components/Button';
import { PageHeader } from '../components/Card';
import { CategoryDot } from '../components/CategoryDot';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState, ErrorState } from '../components/EmptyState';
import { inputClass } from '../components/Field';
import { ChevronLeftIcon, ChevronRightIcon, DownloadIcon, PencilIcon, PlusIcon, SearchIcon, TrashIcon } from '../components/icons';
import { Modal } from '../components/Modal';
import { PageLoading } from '../components/Spinner';
import { useToast } from '../components/Toast';
import { TransactionForm } from '../components/TransactionForm';
import { useAsyncData } from '../hooks/useAsyncData';
import { useCategories } from '../hooks/useCategories';
import { useDebounce } from '../hooks/useDebounce';
import { formatDate } from '../lib/dates';
import { formatCents } from '../lib/money';
import { errorMessage } from '../lib/serverErrors';

const PAGE_SIZE = 20;
const GRID = 'grid grid-cols-[1fr_auto] gap-x-4 md:grid-cols-[110px_minmax(0,1fr)_180px_90px_130px_88px] md:items-center';

export function TransactionsPage() {
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [type, setType] = useState<CategoryType | ''>('');
  const [categoryId, setCategoryId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sort, setSort] = useState<SortKey>('-date');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Transaction | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Transaction | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const debouncedSearch = useDebounce(search, 300);
  const categories = useCategories();
  const allCategories = useMemo(() => categories.data ?? [], [categories.data]);
  const byId = useMemo(() => new Map(allCategories.map((c) => [c.id, c])), [allCategories]);

  const query: TransactionQuery = { type, categoryId, from, to, q: debouncedSearch, sort, page, pageSize: PAGE_SIZE };
  const key = JSON.stringify(query);
  const list = useAsyncData(() => api.listTransactions(query), key);

  const filterCategories = allCategories.filter((c) => !type || c.type === type);
  const dateRangeInvalid = !!from && !!to && from > to;

  const resetPage = () => setPage(1);
  const total = list.data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const rows = list.data?.data ?? [];
  const filtersActive = !!(search || type || categoryId || from || to);

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await api.deleteTransaction(deleting.id);
      toast.success('Transaction deleted');
      setDeleting(null);
      if (rows.length === 1 && page > 1) setPage(page - 1);
      else list.reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setDeleteBusy(false);
    }
  };

  const exportCsv = () => {
    const a = document.createElement('a');
    a.href = api.exportUrl({ type, categoryId, from, to, q: debouncedSearch, sort });
    a.download = 'transactions.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast.success('Exporting CSV with the current filters');
  };

  const clearFilters = () => {
    setSearch('');
    setType('');
    setCategoryId('');
    setFrom('');
    setTo('');
    resetPage();
  };

  const labelCls = 'mb-1 block text-xs font-medium text-slate-700';

  return (
    <>
      <PageHeader title="Transactions" subtitle="Everything you have earned and spent">
        <Button variant="secondary" onClick={exportCsv}>
          <DownloadIcon width={16} height={16} />
          Export CSV
        </Button>
        <Button onClick={() => setEditing('new')}>
          <PlusIcon width={16} height={16} />
          Add transaction
        </Button>
      </PageHeader>

      <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="sm:col-span-2">
            <label htmlFor="tx-search" className={labelCls}>
              Search
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-500">
                <SearchIcon width={16} height={16} />
              </span>
              <input
                id="tx-search"
                data-testid="search-input"
                type="search"
                placeholder="Description or notes"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  resetPage();
                }}
                className={`${inputClass} pl-9`}
              />
            </div>
          </div>
          <div>
            <label htmlFor="tx-type" className={labelCls}>
              Income / expense
            </label>
            <select
              id="tx-type"
              data-testid="filter-type"
              value={type}
              onChange={(e) => {
                const next = e.target.value as CategoryType | '';
                setType(next);
                if (next && byId.get(Number(categoryId))?.type !== next) setCategoryId('');
                resetPage();
              }}
              className={inputClass}
            >
              <option value="">All types</option>
              <option value="expense">Expense</option>
              <option value="income">Income</option>
            </select>
          </div>
          <div>
            <label htmlFor="tx-category" className={labelCls}>
              Categories
            </label>
            <select
              id="tx-category"
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                resetPage();
              }}
              className={inputClass}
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
            <label htmlFor="tx-from" className={labelCls}>
              From
            </label>
            <input
              id="tx-from"
              type="date"
              value={from}
              onChange={(e) => {
                setFrom(e.target.value);
                resetPage();
              }}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="tx-to" className={labelCls}>
              To
            </label>
            <input
              id="tx-to"
              type="date"
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
                resetPage();
              }}
              className={inputClass}
            />
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <label htmlFor="tx-sort" className={labelCls}>
              Sort by
            </label>
            <select
              id="tx-sort"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value as SortKey);
                resetPage();
              }}
              className={`${inputClass} !w-52`}
            >
              <option value="-date">Date (newest first)</option>
              <option value="date">Date (oldest first)</option>
              <option value="-amount">Amount (high to low)</option>
              <option value="amount">Amount (low to high)</option>
            </select>
          </div>
          {filtersActive && (
            <Button variant="ghost" onClick={clearFilters}>
              Clear filters
            </Button>
          )}
        </div>
        {dateRangeInvalid && (
          <p data-testid="form-error" className="mt-2 text-sm text-red-700">
            The start date must be on or before the end date.
          </p>
        )}
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" aria-busy={list.loading}>
        {list.error && !list.data ? (
          <ErrorState message={list.error.message} onRetry={list.reload} />
        ) : list.loading && !list.data ? (
          <PageLoading label="Loading transactions" />
        ) : rows.length === 0 ? (
          <EmptyState
            title={filtersActive ? 'No matching transactions' : 'No transactions yet'}
            message={
              filtersActive
                ? 'Try adjusting or clearing your filters.'
                : 'Use the Add transaction button above to record your first income or expense.'
            }
            action={
              filtersActive ? (
                <Button variant="secondary" onClick={clearFilters}>
                  Clear filters
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <div
              className={`${GRID} hidden border-b border-slate-200 bg-slate-50 px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-600 md:grid`}
            >
              <span>Date</span>
              <span>Description</span>
              <span>Category</span>
              <span>Type</span>
              <span className="text-right">Amount</span>
              <span className="sr-only">Actions</span>
            </div>
            <ul className={`divide-y divide-slate-100 ${list.loading ? 'opacity-60' : ''}`}>
              {rows.map((t) => {
                const cat = byId.get(t.categoryId);
                const isExpense = t.type === 'expense';
                return (
                  <li key={t.id} data-testid="transaction-row" className={`${GRID} gap-y-1 px-5 py-3.5 hover:bg-slate-50`}>
                    <span className="order-2 text-sm text-slate-600 md:order-none">{formatDate(t.date)}</span>
                    <span className="order-1 min-w-0 md:order-none">
                      <span className="block truncate text-sm font-medium text-slate-900">{t.description}</span>
                      {t.notes && <span className="block truncate text-xs text-slate-600">{t.notes}</span>}
                    </span>
                    <span className="order-4 flex min-w-0 items-center gap-2 text-sm text-slate-700 md:order-none">
                      <CategoryDot color={cat?.color ?? '#94a3b8'} />
                      <span className="truncate">{cat?.name ?? 'Unknown'}</span>
                    </span>
                    <span className="order-5 md:order-none">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                          isExpense ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {isExpense ? 'Expense' : 'Income'}
                      </span>
                    </span>
                    <span
                      className={`order-3 text-right text-sm font-semibold tabular-nums md:order-none ${
                        isExpense ? 'text-red-700' : 'text-emerald-700'
                      }`}
                    >
                      {isExpense ? '-' : '+'}
                      {formatCents(t.amountCents)}
                    </span>
                    <span className="order-6 col-span-2 flex justify-end gap-1 md:order-none md:col-span-1">
                      <IconButton label="Edit" onClick={() => setEditing(t)}>
                        <PencilIcon />
                      </IconButton>
                      <IconButton label="Delete" tone="danger" onClick={() => setDeleting(t)}>
                        <TrashIcon />
                      </IconButton>
                    </span>
                  </li>
                );
              })}
            </ul>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-5 py-3">
              <p className="text-sm text-slate-600" aria-live="polite">
                Page {list.data?.page ?? page} of {pageCount} · {total} transaction{total === 1 ? '' : 's'}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  data-testid="pagination-prev"
                  disabled={page <= 1}
                  onClick={() => setPage(page - 1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <ChevronLeftIcon width={16} height={16} />
                  Previous
                </button>
                <button
                  type="button"
                  data-testid="pagination-next"
                  disabled={page >= pageCount}
                  onClick={() => setPage(page + 1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Next
                  <ChevronRightIcon width={16} height={16} />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {editing && (
        <Modal title={editing === 'new' ? 'Add transaction' : 'Edit transaction'} onClose={() => setEditing(null)}>
          <TransactionForm
            categories={allCategories}
            transaction={editing === 'new' ? undefined : editing}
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
          title="Delete transaction"
          message={`Delete "${deleting.description}" (${formatCents(deleting.amountCents)})? This cannot be undone.`}
          busy={deleteBusy}
          onCancel={() => setDeleting(null)}
          onConfirm={confirmDelete}
        />
      )}
    </>
  );
}
