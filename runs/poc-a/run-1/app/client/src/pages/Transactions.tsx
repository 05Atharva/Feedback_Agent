import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { PAGE_SIZE, api, errorMessage, exportUrl } from '../api/client';
import { ConfirmDialog, Modal } from '../components/Modal';
import { TransactionForm } from '../components/TransactionForm';
import { useToast } from '../components/Toast';
import { DownloadIcon, PencilIcon, PlusIcon, ReceiptIcon, SearchIcon, TrashIcon } from '../components/icons';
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
  buttonClass,
  cardClass,
  inputClass,
} from '../components/ui';
import { useDebounce, useDocumentTitle, useQuery } from '../hooks/hooks';
import { formatDate } from '../lib/date';
import { formatCents } from '../lib/money';
import type { SortKey, Transaction, TransactionFilters } from '../types';

const EMPTY_FILTERS: TransactionFilters = { q: '', type: '', categoryId: '', from: '', to: '', sort: '-date' };

const sortOptions: { value: SortKey; label: string }[] = [
  { value: '-date', label: 'Newest first' },
  { value: 'date', label: 'Oldest first' },
  { value: '-amount', label: 'Amount: high to low' },
  { value: 'amount', label: 'Amount: low to high' },
];

function Select({
  label,
  value,
  onChange,
  children,
  testId,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  children: ReactNode;
  testId?: string;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-800">
        {label}
      </label>
      <select
        id={id}
        data-testid={testId}
        className={inputClass}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {children}
      </select>
    </div>
  );
}

export default function Transactions() {
  useDocumentTitle('Transactions');
  const toast = useToast();

  const [filters, setFilters] = useState<TransactionFilters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const debouncedQ = useDebounce(filters.q, 300);
  const { type, categoryId, from, to, sort } = filters;
  const effective = useMemo<TransactionFilters>(
    () => ({ q: debouncedQ, type, categoryId, from, to, sort }),
    [debouncedQ, type, categoryId, from, to, sort],
  );

  const catFetcher = useCallback(() => api.listCategories(), []);
  const categoriesQuery = useQuery(catFetcher);
  const categories = useMemo(() => categoriesQuery.data ?? [], [categoriesQuery.data]);
  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const listFetcher = useCallback(() => api.listTransactions(effective, page), [effective, page]);
  const list = useQuery(listFetcher);

  const [editing, setEditing] = useState<Transaction | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Transaction | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  function update(patch: Partial<TransactionFilters>) {
    setFilters((f) => {
      const next = { ...f, ...patch };
      // A selected category must match the type filter.
      if (next.type && next.categoryId) {
        const cat = categoryById.get(Number(next.categoryId));
        if (cat && cat.type !== next.type) next.categoryId = '';
      }
      return next;
    });
    setPage(1);
  }

  const total = list.data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const rows = list.data?.data ?? [];

  // If the current page no longer exists (e.g. after deleting the last row), step back.
  useEffect(() => {
    if (list.data && list.data.data.length === 0 && list.data.total > 0 && page > 1) {
      setPage(Math.max(1, Math.ceil(list.data.total / PAGE_SIZE)));
    }
  }, [list.data, page]);

  const filtersActive =
    filters.q.trim() !== '' || filters.type !== '' || filters.categoryId !== '' || filters.from !== '' || filters.to !== '';

  const categoryOptions = categories.filter((c) => !filters.type || c.type === filters.type);

  async function confirmDelete() {
    if (!deleting) return;
    setDeletingBusy(true);
    try {
      await api.deleteTransaction(deleting.id);
      toast.success('Transaction deleted');
      setDeleting(null);
      list.reload();
    } catch (err) {
      toast.error(errorMessage(err));
      setDeleting(null);
    } finally {
      setDeletingBusy(false);
    }
  }

  const csvHref = exportUrl(effective);

  return (
    <div>
      <PageHeader
        title="Transactions"
        description="Everything you've earned and spent."
        actions={
          <>
            <a
              href={csvHref}
              download="transactions.csv"
              role="button"
              className={buttonClass('secondary')}
              onKeyDown={(e) => {
                if (e.key === ' ') {
                  e.preventDefault();
                  e.currentTarget.click();
                }
              }}
            >
              <DownloadIcon />
              Export CSV
            </a>
            <Button
              variant="primary"
              icon={<PlusIcon />}
              onClick={() => setEditing('new')}
              disabled={categoriesQuery.loading || categoriesQuery.error !== undefined}
            >
              Add transaction
            </Button>
          </>
        }
      />

      <section aria-label="Filters" className={`${cardClass} mb-4 p-4`}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-7">
          <div className="col-span-2 sm:col-span-3 xl:col-span-2">
            <label htmlFor="tx-search" className="mb-1.5 block text-sm font-medium text-slate-800">
              Search
            </label>
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                id="tx-search"
                data-testid="search-input"
                type="search"
                placeholder="Search transactions"
                autoComplete="off"
                className={`${inputClass} pl-9`}
                value={filters.q}
                onChange={(e) => update({ q: e.target.value })}
              />
            </div>
          </div>
          <Select label="Show" testId="filter-type" value={filters.type} onChange={(v) => update({ type: v as TransactionFilters['type'] })}>
            <option value="">All types</option>
            <option value="expense">Expense</option>
            <option value="income">Income</option>
          </Select>
          <Select label="Group" value={filters.categoryId} onChange={(v) => update({ categoryId: v })}>
            <option value="">All categories</option>
            {categoryOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <div className="col-span-2 sm:col-span-1">
            <Select label="Sort by" value={filters.sort} onChange={(v) => update({ sort: v as SortKey })}>
              {sortOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label htmlFor="tx-from" className="mb-1.5 block text-sm font-medium text-slate-800">
              From
            </label>
            <input id="tx-from" type="date" className={inputClass} value={filters.from} max={filters.to || undefined} onChange={(e) => update({ from: e.target.value })} />
          </div>
          <div>
            <label htmlFor="tx-to" className="mb-1.5 block text-sm font-medium text-slate-800">
              To
            </label>
            <input id="tx-to" type="date" className={inputClass} value={filters.to} min={filters.from || undefined} onChange={(e) => update({ to: e.target.value })} />
          </div>
        </div>
        {filtersActive && (
          <div className="mt-3 flex justify-end">
            <Button
              variant="ghost"
              onClick={() => {
                setFilters((f) => ({ ...EMPTY_FILTERS, sort: f.sort }));
                setPage(1);
              }}
            >
              Clear filters
            </Button>
          </div>
        )}
      </section>

      {list.loading && (
        <LoadingBlock label="Loading transactions">
          <div className={`${cardClass} divide-y divide-slate-100`}>
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="flex items-center gap-4 p-4">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-4 flex-1" />
                <Skeleton className="h-4 w-20" />
              </div>
            ))}
          </div>
        </LoadingBlock>
      )}
      {!list.loading && list.error !== undefined && (
        <ErrorState message={errorMessage(list.error)} onRetry={list.reload} />
      )}

      {!list.loading && list.data && (
        <div className={`${cardClass} overflow-hidden`}>
          {rows.length === 0 && list.data.total === 0 ? (
            filtersActive ? (
              <EmptyState
                icon={<SearchIcon className="h-6 w-6" />}
                title="No transactions match your filters"
                description="Try a different search or widen the date range."
              />
            ) : (
              <EmptyState
                icon={<ReceiptIcon className="h-6 w-6" />}
                title="No transactions yet"
                description="Use Add transaction to record your first income or expense."
              />
            )
          ) : (
            <>
              <table className="block w-full md:table">
                <caption className="sr-only">Transactions, page {page} of {pageCount}</caption>
                <thead className="hidden border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-600 md:table-header-group">
                  <tr>
                    <th scope="col" className="px-4 py-3">Date</th>
                    <th scope="col" className="px-4 py-3">Description</th>
                    <th scope="col" className="px-4 py-3">Category</th>
                    <th scope="col" className="px-4 py-3">Type</th>
                    <th scope="col" className="px-4 py-3 text-right">Amount</th>
                    <th scope="col" className="px-4 py-3 text-right"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="block divide-y divide-slate-100 md:table-row-group">
                  {rows.map((t) => {
                    const cat = categoryById.get(t.categoryId);
                    return (
                      <tr
                        key={t.id}
                        data-testid="transaction-row"
                        data-type={t.type}
                        className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 px-4 py-3 hover:bg-slate-50 md:table-row md:px-0 md:py-0"
                      >
                        <td className="whitespace-nowrap text-xs text-slate-600 max-md:col-start-1 max-md:row-start-3 md:px-4 md:py-3 md:text-sm">
                          {formatDate(t.date)}
                        </td>
                        <td className="min-w-0 font-medium text-slate-900 max-md:col-start-1 max-md:row-start-1 md:max-w-xs md:px-4 md:py-3">
                          <span className="block truncate">{t.description}</span>
                        </td>
                        <td className="text-sm text-slate-700 max-md:col-start-1 max-md:row-start-2 md:px-4 md:py-3">
                          <span className="inline-flex items-center gap-2">
                            <ColorDot color={cat?.color ?? '#94a3b8'} />
                            {cat?.name ?? 'Unknown'}
                          </span>
                        </td>
                        <td className="max-md:col-start-2 max-md:row-start-2 max-md:justify-self-end md:px-4 md:py-3">
                          <TypeBadge type={t.type} />
                        </td>
                        <td
                          className={`whitespace-nowrap text-right font-semibold tabular-nums max-md:col-start-2 max-md:row-start-1 md:px-4 md:py-3 ${
                            t.type === 'income' ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {t.type === 'income' ? '+' : '-'}
                          {formatCents(t.amountCents)}
                        </td>
                        <td className="whitespace-nowrap text-right max-md:col-start-2 max-md:row-start-3 max-md:justify-self-end md:px-4 md:py-2">
                          <IconButton label="Edit" onClick={() => setEditing(t)}>
                            <PencilIcon />
                          </IconButton>
                          <IconButton label="Delete" tone="danger" onClick={() => setDeleting(t)}>
                            <TrashIcon />
                          </IconButton>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700 sm:flex-row">
                <p>
                  <span data-testid="pagination-total">{total}</span> {total === 1 ? 'transaction' : 'transactions'}
                </p>
                <div className="flex items-center gap-3">
                  <Button data-testid="pagination-prev" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                    Previous
                  </Button>
                  <span aria-live="polite" className="tabular-nums">
                    Page {page} of {pageCount}
                  </span>
                  <Button data-testid="pagination-next" disabled={page >= pageCount} onClick={() => setPage((p) => p + 1)}>
                    Next
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {editing && (
        <Modal title={editing === 'new' ? 'New transaction' : 'Edit transaction'} onClose={() => setEditing(null)}>
          <TransactionForm
            categories={categories}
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
          busy={deletingBusy}
          onCancel={() => setDeleting(null)}
          onConfirm={confirmDelete}
          message={
            <p>
              Delete <strong>{deleting.description}</strong> ({formatCents(deleting.amountCents)} on{' '}
              {formatDate(deleting.date)})? This can't be undone.
            </p>
          }
        />
      )}
    </div>
  );
}
