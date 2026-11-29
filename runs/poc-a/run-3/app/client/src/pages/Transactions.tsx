import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, type Category, type Transaction, type TransactionSort, type TransactionType } from '../api';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { inputClass } from '../components/FormField';
import { DownloadIcon, EditIcon, PlusIcon, TrashIcon } from '../components/icons';
import { Modal } from '../components/Modal';
import { Money } from '../components/Money';
import { useToast } from '../components/Toast';
import { TransactionForm } from '../components/TransactionForm';
import { Button, Card, CategoryDot, EmptyState, ErrorAlert, IconButton, LoadingBlock, PageHeader, TypeBadge } from '../components/ui';
import { useCategories } from '../hooks/useCategories';
import { useDebounced } from '../hooks/useDebounced';
import { errorMessage, useQuery } from '../hooks/useQuery';
import { formatDate } from '../lib/dates';

const PAGE_SIZE = 20;

const SORTS: { value: TransactionSort; label: string }[] = [
  { value: '-date', label: 'Newest first' },
  { value: 'date', label: 'Oldest first' },
  { value: '-amount', label: 'Amount: high to low' },
  { value: 'amount', label: 'Amount: low to high' },
];

function Labeled({ label, htmlFor, children, className = '' }: { label: string; htmlFor: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="mb-1 block text-xs font-medium text-slate-700">
        {label}
      </label>
      {children}
    </div>
  );
}

type Dialog = { kind: 'form'; transaction?: Transaction } | { kind: 'delete'; transaction: Transaction } | null;

export function Transactions() {
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [type, setType] = useState<'' | TransactionType>('');
  const [categoryId, setCategoryId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sort, setSort] = useState<TransactionSort>('-date');
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const q = useDebounced(search.trim(), 300);

  const categories = useCategories();
  const all = useMemo(() => categories.data ?? [], [categories.data]);
  const filterCategories = all.filter((c) => !type || c.type === type);
  const rangeInvalid = Boolean(from && to && from > to);

  const filters = useMemo(
    () => ({
      type: type || undefined,
      categoryId: categoryId ? Number(categoryId) : undefined,
      from: from || undefined,
      to: to || undefined,
      q: q || undefined,
      sort,
    }),
    [type, categoryId, from, to, q, sort],
  );

  // Any change in filters returns to the first page.
  useEffect(() => setPage(1), [filters]);

  const list = useQuery(
    (signal) => (rangeInvalid ? Promise.resolve({ data: [], page: 1, pageSize: PAGE_SIZE, total: 0 }) : api.transactions.list({ ...filters, page, pageSize: PAGE_SIZE }, signal)),
    [filters, page, rangeInvalid],
  );

  const result = list.data;
  const total = result?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const hasFilters = Boolean(type || categoryId || from || to || q);
  const catById = (id: number): Category | undefined => all.find((c) => c.id === id);

  // If the last row of the last page was removed, step back a page.
  useEffect(() => {
    if (result && result.data.length === 0 && page > 1 && total > 0) setPage(Math.max(1, Math.ceil(total / PAGE_SIZE)));
  }, [result, page, total]);

  function onTypeChange(next: '' | TransactionType) {
    setType(next);
    const selected = all.find((c) => String(c.id) === categoryId);
    if (next && selected && selected.type !== next) setCategoryId('');
  }

  function clearFilters() {
    setSearch('');
    setType('');
    setCategoryId('');
    setFrom('');
    setTo('');
  }

  async function confirmDelete() {
    if (dialog?.kind !== 'delete') return;
    setDeleting(true);
    try {
      await api.transactions.remove(dialog.transaction.id);
      toast.success('Transaction deleted');
      setDialog(null);
      list.reload();
    } catch (err) {
      toast.error(errorMessage(err));
      setDialog(null);
    } finally {
      setDeleting(false);
    }
  }

  async function exportCsv() {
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
      toast.success('Export started');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setExporting(false);
    }
  }

  const rows = result?.data ?? [];
  const firstShown = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const lastShown = Math.min(total, page * PAGE_SIZE);

  return (
    <>
      <PageHeader
        title="Transactions"
        description="Search, filter and manage everything you have earned and spent."
        actions={
          <>
            <Button onClick={exportCsv} loading={exporting}>
              <DownloadIcon className="h-4 w-4" />
              Export CSV
            </Button>
            <Button variant="primary" onClick={() => setDialog({ kind: 'form' })}>
              <PlusIcon className="h-4 w-4" />
              Add transaction
            </Button>
          </>
        }
      />

      <Card className="mb-4 p-3 sm:p-4">
        <div className="grid grid-cols-2 gap-x-3 gap-y-2.5 sm:gap-y-3 lg:grid-cols-12">
          <Labeled label="Search" htmlFor="tx-search" className="col-span-2 lg:col-span-4">
            <input
              id="tx-search"
              type="search"
              data-testid="search-input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Description or notes"
              className={`${inputClass} border-slate-300`}
            />
          </Labeled>
          <Labeled label="Show" htmlFor="tx-type" className="lg:col-span-2">
            <select id="tx-type" data-testid="filter-type" value={type} onChange={(e) => onTypeChange(e.target.value as '' | TransactionType)} className={`${inputClass} border-slate-300`}>
              <option value="">All types</option>
              <option value="expense">Expense</option>
              <option value="income">Income</option>
            </select>
          </Labeled>
          <Labeled label="Group" htmlFor="tx-category" className="lg:col-span-3">
            <select id="tx-category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={`${inputClass} border-slate-300`}>
              <option value="">All categories</option>
              {filterCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Labeled>
          <Labeled label="Sort by" htmlFor="tx-sort" className="col-span-2 sm:col-span-1 lg:col-span-3">
            <select id="tx-sort" value={sort} onChange={(e) => setSort(e.target.value as TransactionSort)} className={`${inputClass} border-slate-300`}>
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </Labeled>
          <Labeled label="From" htmlFor="tx-from" className="lg:col-span-3">
            <input id="tx-from" type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className={`${inputClass} border-slate-300`} />
          </Labeled>
          <Labeled label="To" htmlFor="tx-to" className="lg:col-span-3">
            <input id="tx-to" type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className={`${inputClass} border-slate-300`} />
          </Labeled>
          {hasFilters && (
            <div className="col-span-2 flex items-end lg:col-span-3">
              <Button variant="ghost" onClick={clearFilters}>
                Clear filters
              </Button>
            </div>
          )}
        </div>
        {rangeInvalid && (
          <p role="alert" className="mt-3 text-sm font-medium text-rose-700">
            The start date must not be after the end date.
          </p>
        )}
      </Card>

      {list.error && (
        <div className="mb-4">
          <ErrorAlert message={list.error.message} onRetry={list.reload} />
        </div>
      )}

      <Card className="overflow-hidden">
        {list.loading && !result ? (
          <LoadingBlock label="Loading transactions" />
        ) : rows.length === 0 && !list.error ? (
          <EmptyState
            title={hasFilters ? 'No transactions match your filters' : 'No transactions yet'}
            message={hasFilters ? 'Try changing or clearing the filters.' : 'Use the Add transaction button above to record your first income or expense.'}
          />
        ) : (
          <div className={list.loading ? 'opacity-60 transition-opacity' : 'transition-opacity'} aria-busy={list.loading}>
            <table className="block w-full text-left text-sm md:table">
              <caption className="sr-only">Transactions</caption>
              <thead className="hidden border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600 md:table-header-group">
                <tr>
                  <th scope="col" className="px-5 py-3">Date</th>
                  <th scope="col" className="px-3 py-3">Description</th>
                  <th scope="col" className="px-3 py-3">Category</th>
                  <th scope="col" className="px-3 py-3">Type</th>
                  <th scope="col" className="px-3 py-3 text-right">Amount</th>
                  <th scope="col" className="px-5 py-3 text-right"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="block md:table-row-group">
                {rows.map((t) => {
                  const cat = catById(t.categoryId);
                  return (
                    <tr
                      key={t.id}
                      data-testid="transaction-row"
                      className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 border-b border-slate-100 px-4 py-3 last:border-0 hover:bg-slate-50 md:table-row md:px-0 md:py-0"
                    >
                      <td className="col-start-1 row-start-3 text-xs text-slate-600 md:table-cell md:whitespace-nowrap md:px-5 md:py-3.5 md:text-sm">{formatDate(t.date)}</td>
                      <td className="col-start-1 row-start-1 min-w-0 md:table-cell md:max-w-xs md:px-3 md:py-3.5">
                        <span className="block truncate font-medium text-slate-900">{t.description}</span>
                        {t.notes && <span className="hidden truncate text-xs text-slate-600 md:block">{t.notes}</span>}
                      </td>
                      <td className="col-start-1 row-start-2 md:table-cell md:px-3 md:py-3.5">
                        <span className="inline-flex items-center gap-2 text-slate-700">
                          {cat && <CategoryDot color={cat.color} />}
                          {cat?.name ?? `Category ${t.categoryId}`}
                        </span>
                      </td>
                      <td className="col-start-2 row-start-2 justify-self-end md:table-cell md:px-3 md:py-3.5">
                        <TypeBadge type={t.type} />
                      </td>
                      <td className="col-start-2 row-start-1 justify-self-end text-right font-semibold md:table-cell md:px-3 md:py-3.5">
                        <Money cents={t.amountCents} tone={t.type} />
                      </td>
                      <td className="col-start-2 row-start-3 justify-self-end md:table-cell md:px-5 md:py-2 md:text-right">
                        <div className="-mr-2 flex justify-end gap-1">
                          <IconButton label="Edit" onClick={() => setDialog({ kind: 'form', transaction: t })}>
                            <EditIcon className="h-4 w-4" />
                          </IconButton>
                          <IconButton label="Delete" danger onClick={() => setDialog({ kind: 'delete', transaction: t })}>
                            <TrashIcon className="h-4 w-4" />
                          </IconButton>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {result && total > 0 && (
          <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700 sm:flex-row">
            <p>
              Showing {firstShown}&ndash;{lastShown} of {total} &middot; Page {page} of {totalPages}
            </p>
            <div className="flex gap-2">
              <Button data-testid="pagination-prev" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}>
                Previous
              </Button>
              <Button data-testid="pagination-next" onClick={() => setPage((p) => p + 1)} disabled={page >= totalPages}>
                Next
              </Button>
            </div>
          </div>
        )}
      </Card>

      {dialog?.kind === 'form' && (
        <Modal title={dialog.transaction ? 'Edit transaction' : 'New transaction'} onClose={() => setDialog(null)}>
          <TransactionForm
            categories={all}
            transaction={dialog.transaction}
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
          title="Delete transaction"
          message={`Delete "${dialog.transaction.description}"? This cannot be undone.`}
          busy={deleting}
          onConfirm={confirmDelete}
          onCancel={() => setDialog(null)}
        />
      )}
    </>
  );
}
