import { useCallback, useMemo, useState } from 'react';
import { api, errorMessage } from '../api/client';
import type { Transaction, TransactionFilters, TransactionInput, TransactionSort, TxType } from '../api/types';
import { Button, IconButton } from '../components/Button';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { SelectField, TextField } from '../components/fields';
import { ChevronLeftIcon, ChevronRightIcon, DownloadIcon, PencilIcon, PlusIcon, TrashIcon } from '../components/icons';
import { Modal } from '../components/Modal';
import { Card, PageHeader } from '../components/PageHeader';
import { LoadingBlock } from '../components/Spinner';
import { useToast } from '../components/Toast';
import { TransactionForm } from '../components/TransactionForm';
import { useAsyncData } from '../hooks/useAsyncData';
import { useDebounced } from '../hooks/useDebounced';
import { formatDate } from '../lib/dates';
import { formatCents } from '../lib/money';

const PAGE_SIZE = 20;

interface UiFilters {
  q: string;
  type: TxType | '';
  categoryId: string;
  from: string;
  to: string;
  sort: TransactionSort;
}

const DEFAULT_FILTERS: UiFilters = { q: '', type: '', categoryId: '', from: '', to: '', sort: '-date' };

export default function TransactionsPage() {
  const toast = useToast();
  const [filters, setFilters] = useState<UiFilters>(DEFAULT_FILTERS);
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Transaction | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Transaction | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [exporting, setExporting] = useState(false);

  const debouncedQ = useDebounced(filters.q, 300);
  const rangeInvalid = Boolean(filters.from && filters.to && filters.from > filters.to);

  const queryFilters = useMemo<TransactionFilters>(
    () => ({
      q: debouncedQ,
      type: filters.type,
      categoryId: filters.categoryId,
      from: filters.from,
      to: filters.to,
      sort: filters.sort,
    }),
    [debouncedQ, filters.type, filters.categoryId, filters.from, filters.to, filters.sort],
  );

  const fetchCategories = useCallback(() => api.categories(), []);
  const categoriesState = useAsyncData(fetchCategories);
  const categories = useMemo(() => categoriesState.data ?? [], [categoriesState.data]);
  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const fetchList = useCallback(
    () =>
      rangeInvalid
        ? Promise.resolve({ data: [] as Transaction[], page: 1, pageSize: PAGE_SIZE, total: 0 })
        : api.transactions({ ...queryFilters, page, pageSize: PAGE_SIZE }),
    [queryFilters, page, rangeInvalid],
  );
  const list = useAsyncData(fetchList);

  const update = (patch: Partial<UiFilters>) => {
    setFilters((f) => {
      const next = { ...f, ...patch };
      if (next.categoryId && next.type) {
        const cat = categories.find((c) => String(c.id) === next.categoryId);
        if (cat && cat.type !== next.type) next.categoryId = '';
      }
      return next;
    });
    setPage(1);
  };

  const filterCategories = categories.filter((c) => !filters.type || c.type === filters.type);
  const filtersActive = Boolean(filters.q || filters.type || filters.categoryId || filters.from || filters.to);

  const total = list.data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const rows = list.data?.data ?? [];
  const firstShown = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const lastShown = Math.min(total, (page - 1) * PAGE_SIZE + rows.length);

  const save = async (input: TransactionInput) => {
    if (editing && editing !== 'new') {
      await api.updateTransaction(editing.id, input);
      toast.success('Transaction updated');
    } else {
      await api.createTransaction(input);
      toast.success('Transaction added');
    }
    setEditing(null);
    list.reload();
  };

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
      setDeleting(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  const exportCsv = async () => {
    setExporting(true);
    try {
      const blob = await api.exportTransactions(queryFilters);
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
  };

  return (
    <div>
      <PageHeader
        title="Transactions"
        subtitle="Record, search and export your income and expenses"
        actions={
          <>
            <Button onClick={exportCsv} loading={exporting} icon={<DownloadIcon width={18} height={18} />}>
              Export CSV
            </Button>
            <Button variant="primary" onClick={() => setEditing('new')} icon={<PlusIcon width={18} height={18} />}>
              Add transaction
            </Button>
          </>
        }
      />

      <Card className="mb-4 p-4">
        <div className="space-y-4">
          <TextField
            label="Search"
            type="search"
            data-testid="search-input"
            placeholder="Search descriptions and notes"
            value={filters.q}
            onChange={(e) => update({ q: e.target.value })}
          />
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
            <SelectField
              label="Show"
              data-testid="filter-type"
              value={filters.type}
              onChange={(e) => update({ type: e.target.value as TxType | '' })}
            >
              <option value="">All types</option>
              <option value="expense">Expenses</option>
              <option value="income">Income</option>
            </SelectField>
            <SelectField label="Filed under" value={filters.categoryId} onChange={(e) => update({ categoryId: e.target.value })}>
              <option value="">All categories</option>
              {filterCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </SelectField>
            <TextField label="From" type="date" value={filters.from} onChange={(e) => update({ from: e.target.value })} />
            <TextField
              label="To"
              type="date"
              value={filters.to}
              error={rangeInvalid ? 'End date must not be before the start date' : undefined}
              onChange={(e) => update({ to: e.target.value })}
            />
            <div className="col-span-2 lg:col-span-1">
            <SelectField label="Sort by" value={filters.sort} onChange={(e) => update({ sort: e.target.value as TransactionSort })}>
              <option value="-date">Newest first</option>
              <option value="date">Oldest first</option>
              <option value="-amount">Highest amount</option>
              <option value="amount">Lowest amount</option>
            </SelectField>
            </div>
          </div>
        </div>
      </Card>

      <Card>
        {list.loading && !list.data && <LoadingBlock label="Loading transactions..." />}
        {list.error && !list.loading && <ErrorState message={errorMessage(list.error)} onRetry={list.reload} />}
        {list.data && !list.error && (
          <div aria-busy={list.loading} className={list.loading ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
            {rows.length === 0 ? (
              filtersActive ? (
                <EmptyState
                  title="No matching transactions"
                  description="Try adjusting or clearing your filters."
                  action={<Button onClick={() => update({ ...DEFAULT_FILTERS, sort: filters.sort })}>Clear filters</Button>}
                />
              ) : (
                <EmptyState
                  title="No transactions yet"
                  description="Use the add button above to record your first income or expense."
                />
              )
            ) : (
              <>
                <div className="txn-grid hidden border-b border-slate-200 px-5 py-3 text-xs font-medium uppercase tracking-wide text-slate-600 md:grid" aria-hidden="true">
                  <span className="txn-date">Date</span>
                  <span className="txn-desc">Description</span>
                  <span className="txn-cat">Category</span>
                  <span className="txn-type">Type</span>
                  <span className="txn-amount text-right">Amount</span>
                  <span className="txn-actions" />
                </div>
                <ul className="divide-y divide-slate-100">
                  {rows.map((t) => {
                    const cat = categoryById.get(t.categoryId);
                    const income = t.type === 'income';
                    return (
                      <li key={t.id} data-testid="transaction-row" className="txn-grid px-4 py-3.5 hover:bg-slate-50 md:px-5">
                        <time dateTime={t.date} className="txn-date text-xs text-slate-600 md:text-sm">
                          {formatDate(t.date)}
                        </time>
                        <div className="txn-desc min-w-0">
                          <p className="truncate text-sm font-medium text-slate-900">{t.description}</p>
                          {t.notes && <p className="hidden truncate text-xs text-slate-600 md:block">{t.notes}</p>}
                        </div>
                        <span className="txn-cat flex min-w-0 items-center gap-2 text-sm text-slate-700">
                          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: cat?.color ?? '#94a3b8' }} aria-hidden="true" />
                          <span className="truncate">{cat?.name ?? 'Unknown'}</span>
                        </span>
                        <span
                          className={`txn-type inline-flex w-fit items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                            income ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'
                          }`}
                        >
                          {income ? 'Income' : 'Expense'}
                        </span>
                        <span className={`txn-amount text-right text-sm font-semibold tabular-nums ${income ? 'text-emerald-700' : 'text-rose-700'}`}>
                          <span aria-hidden="true">{income ? '+' : '−'}</span>
                          <span>{formatCents(t.amountCents)}</span>
                        </span>
                        <span className="txn-actions flex justify-end gap-0.5">
                          <IconButton aria-label="Edit" onClick={() => setEditing(t)}>
                            <PencilIcon width={18} height={18} />
                          </IconButton>
                          <IconButton aria-label="Delete" tone="danger" onClick={() => setDeleting(t)}>
                            <TrashIcon width={18} height={18} />
                          </IconButton>
                        </span>
                      </li>
                    );
                  })}
                </ul>
                <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 sm:flex-row md:px-5">
                  <p className="text-sm text-slate-600" aria-live="polite">
                    Showing {firstShown}&ndash;{lastShown} of {total}
                  </p>
                  <div className="flex items-center gap-2">
                    <Button
                      data-testid="pagination-prev"
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      disabled={page <= 1}
                      icon={<ChevronLeftIcon width={18} height={18} />}
                    >
                      Previous
                    </Button>
                    <span className="px-1 text-sm text-slate-600">
                      Page {page} of {pageCount}
                    </span>
                    <Button data-testid="pagination-next" onClick={() => setPage((p) => p + 1)} disabled={page >= pageCount}>
                      Next
                      <ChevronRightIcon width={18} height={18} />
                    </Button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </Card>

      {editing && (
        <Modal title={editing === 'new' ? 'New transaction' : 'Edit transaction'} onClose={() => setEditing(null)}>
          <TransactionForm
            categories={categories}
            initial={editing === 'new' ? undefined : editing}
            onSubmit={save}
            onCancel={() => setEditing(null)}
          />
        </Modal>
      )}
      {deleting && (
        <ConfirmDialog
          title="Are you sure?"
          message={`This will permanently remove "${deleting.description}" (${formatCents(deleting.amountCents)}). This cannot be undone.`}
          busy={deleteBusy}
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  );
}
