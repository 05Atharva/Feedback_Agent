import { Button } from "./Button";
import { ChevronLeftIcon, ChevronRightIcon } from "./Icons";

interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  disabled?: boolean;
}

export function Pagination({ page, pageSize, total, onPageChange, disabled }: PaginationProps) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(total, page * pageSize);
  return (
    <div role="group" aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3">
      <p className="text-sm text-slate-600" aria-live="polite">
        Showing <span className="font-semibold text-slate-900">{start}–{end}</span> of{" "}
        <span className="font-semibold text-slate-900">{total}</span>
        <span className="ml-2 text-slate-600">
          (page {Math.min(page, pageCount)} of {pageCount})
        </span>
      </p>
      <div className="flex gap-2">
        <Button
          variant="secondary"
          data-testid="pagination-prev"
          disabled={disabled || page <= 1}
          onClick={() => onPageChange(page - 1)}
          icon={<ChevronLeftIcon width={16} height={16} />}
        >
          Previous
        </Button>
        <Button
          variant="secondary"
          data-testid="pagination-next"
          disabled={disabled || page >= pageCount}
          onClick={() => onPageChange(page + 1)}
        >
          Next
          <ChevronRightIcon width={16} height={16} />
        </Button>
      </div>
    </div>
  );
}
