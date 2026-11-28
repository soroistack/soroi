import { ChevronLeft, ChevronRight } from "lucide-react";
import { IconButton } from "../buttons/IconButton";

interface TablePaginationProps {
  // Zero-based.
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
}

const numbers = new Intl.NumberFormat("en");

export function TablePagination({
  page,
  pageSize,
  total,
  onPageChange,
}: TablePaginationProps) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : page * pageSize + 1;
  const to = Math.min(total, (page + 1) * pageSize);

  return (
    <div className="border-line text-fg-muted flex items-center justify-between gap-4 border-t px-4 py-2.5 text-sm">
      <span className="tabular-nums">
        Showing {numbers.format(from)} to {numbers.format(to)} of{" "}
        {numbers.format(total)}
      </span>
      <div className="flex items-center gap-2">
        <span className="tabular-nums max-sm:hidden">
          Page {numbers.format(page + 1)} of {numbers.format(pageCount)}
        </span>
        <IconButton
          icon={ChevronLeft}
          label="Previous page"
          variant="secondary"
          disabled={page === 0}
          onClick={() => onPageChange(page - 1)}
        />
        <IconButton
          icon={ChevronRight}
          label="Next page"
          variant="secondary"
          disabled={page >= pageCount - 1}
          onClick={() => onPageChange(page + 1)}
        />
      </div>
    </div>
  );
}
